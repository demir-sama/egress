/**
 * Exit health history, I/O side: daily snapshots into Neon, the anonymous token watch list, and CoinGecko OHLCV backfill.
 * No accounts, no IPs, no wallets stored: only token mints, timestamps and what each check found.
 */
import { sql } from "./db.js";
import { cgGet } from "./cg-client.js";
import { tokenRow, crowdFor } from "./coingecko.js";
import { analyzeHolding, pickMainPool } from "./egress.js";
import { quoteToUsdc, toRaw } from "./jupiter.js";
import { rungRow } from "./ladder.js";
import { SNAP_SIZES, SEED_MINTS, WATCH_CAP, SHARDS, RECHECK_MS, compactRung, shardOf, isWatchableMint } from "./history.js";
import { log } from "./log.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const n = (x) => (x == null ? null : Number(x));

/** Reads one stored snapshot row into plain numbers. @param {any} r */
export function readSnap(r) {
  return { id: Number(r.id), mint: r.mint, at: new Date(r.at).toISOString(), source: r.source, symbol: r.symbol, price: n(r.price), priceSource: r.price_source, reserve: n(r.reserve), vol24: n(r.vol24), verdict: r.verdict, verdictMeasure: r.verdict_measure, rungs: typeof r.rungs === "string" ? JSON.parse(r.rungs) : r.rungs || [] };
}

/**
 * One check of one token: price, pool liquidity, 24 h volume, the verdict for a $1,000 sale, and the cost of selling
 * $100, $1k and $10k (read-only Jupiter quotes, paced; estimate when no quote comes back).
 * @param {string} mint
 */
export async function takeSnapshot(mint) {
  const { row, info, pools } = await tokenRow(mint);
  const price = Number(row.price_usd), decimals = row.decimals;
  const reserveKnown = row.total_reserve_in_usd != null && Number.isFinite(Number(row.total_reserve_in_usd));
  const reserve = Number(row.total_reserve_in_usd) || 0;
  const quotes = {};
  let limited = false;
  if (price > 0 && decimals != null) {
    for (const u of SNAP_SIZES) {
      if (limited) { quotes[u] = { ok: false, reason: "skipped" }; continue; }
      quotes[u] = await quoteToUsdc(mint, toRaw(u / price, decimals));
      if (!quotes[u].ok && quotes[u].reason === "rate_limited") limited = true;
      await sleep(1100);
    }
  }
  const rungs = price > 0 ? SNAP_SIZES.map((u) => compactRung(rungRow(u, quotes[u] || null, reserve, reserveKnown))) : [];
  let verdict = "unknown", verdictMeasure = null;
  if (price > 0) {
    const crowd = await crowdFor(mint, pools).catch(() => ({}));
    const h = analyzeHolding({ ...row, balance: String(1000 / price), value_usd: "1000" }, { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null, ...crowd, quote: quotes[1000] || null }, Date.now());
    verdict = h.verdict; verdictMeasure = h.measures?.verdictMeasure || null;
  }
  return { mint, symbol: row.symbol || null, price: price > 0 ? price : null, priceSource: row.price_source || null, reserve: reserveKnown ? reserve : null, vol24: row.volume_usd_h24 != null ? Number(row.volume_usd_h24) : null, verdict, verdictMeasure, rungs, rateLimited: limited };
}

/** @param {any} s snapshot @param {string} source "cron" | "first-watch" */
export async function saveSnapshot(s, source) {
  const r = await sql("INSERT INTO exit_snapshots (mint, source, symbol, price, price_source, reserve, vol24, verdict, verdict_measure, rungs) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) RETURNING id, at", [s.mint, source, s.symbol, s.price, s.priceSource, s.reserve, s.vol24, s.verdict, s.verdictMeasure, JSON.stringify(s.rungs)]);
  await sql("UPDATE watched_tokens SET last_checked = now(), symbol = COALESCE($2, symbol) WHERE mint = $1", [s.mint, s.symbol]);
  return r?.rows?.[0] || null;
}

/** Seeds the shared list once (idempotent). */
export async function ensureSeeds() {
  for (const m of SEED_MINTS) await sql("INSERT INTO watched_tokens (mint, seeded) VALUES ($1, true) ON CONFLICT (mint) DO NOTHING", [m]);
}

/**
 * Anonymous watch: adds a mint to the shared daily list (or counts one more watcher). A newly added token gets its
 * first snapshot right away. @param {string} mint
 * @returns {Promise<{ ok: boolean, status?: number, error?: string, added?: boolean, snapshot?: any }>}
 */
export async function watchToken(mint) {
  if (!isWatchableMint(mint)) return { ok: false, status: 400, error: "That isn't a Solana token address." };
  const have = await sql("SELECT mint FROM watched_tokens WHERE mint = $1", [mint]);
  if (have === null) return { ok: false, status: 503, error: "History storage isn't set up." };
  if (have.rows.length) { await sql("UPDATE watched_tokens SET watchers = watchers + 1 WHERE mint = $1", [mint]); return { ok: true, added: false }; }
  const count = await sql("SELECT count(*)::int AS n FROM watched_tokens", []);
  if ((count?.rows?.[0]?.n || 0) >= WATCH_CAP) return { ok: false, status: 409, error: "The shared watch list is full (" + WATCH_CAP + " tokens). Your browser still keeps it on your list." };
  await sql("INSERT INTO watched_tokens (mint) VALUES ($1) ON CONFLICT (mint) DO NOTHING", [mint]);
  try {
    const s = await takeSnapshot(mint);
    const saved = await saveSnapshot(s, "first-watch");
    return { ok: true, added: true, snapshot: saved };
  } catch (e) {
    log("warn", "watch.first_snapshot_failed", { reason: String(e?.message || e).slice(0, 40) });
    return { ok: true, added: true, snapshot: null };
  }
}

/** Snapshots for many mints in one query, oldest first, last 90 days. @param {string[]} mints */
export async function snapshotsFor(mints) {
  if (!mints.length) return {};
  const r = await sql("SELECT * FROM exit_snapshots WHERE mint = ANY(string_to_array($1, ',')) AND at > now() - interval '90 days' ORDER BY at ASC", [mints.join(",")]);
  const out = Object.fromEntries(mints.map((m) => [m, []]));
  for (const row of r?.rows || []) out[row.mint]?.push(readSnap(row));
  return out;
}

/** Watch rows for mints. @param {string[]} mints */
export async function watchRows(mints) {
  if (!mints.length) return {};
  const r = await sql("SELECT mint, symbol, added_at, seeded, last_checked FROM watched_tokens WHERE mint = ANY(string_to_array($1, ','))", [mints.join(",")]);
  return Object.fromEntries((r?.rows || []).map((w) => [w.mint, { symbol: w.symbol, addedAt: w.added_at, seeded: w.seeded, lastChecked: w.last_checked ? new Date(w.last_checked).toISOString() : null }]));
}

/** Backfill: the main pool's daily candles from CoinGecko onchain OHLCV (past trading activity, not exit cost). @param {string} mint */
export async function backfillRaw(mint) {
  try {
    const main = pickMainPool(await cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1"));
    if (!main) return null;
    const j = await cgGet("/onchain/networks/solana/pools/" + main.address + "/ohlcv/day?limit=31&currency=usd&token=" + mint);
    return { pool: main.name || null, list: j?.data?.attributes?.ohlcv_list || [] };
  } catch { return null; }
}

/**
 * The daily job for one shard: tokens not checked in the last 20 hours, one at a time, within a time budget.
 * @param {number} shard @param {{ budgetMs?: number }} [opts]
 */
export async function runShard(shard, opts = {}) {
  const started = Date.now(), budget = opts.budgetMs ?? 240_000;
  await ensureSeeds();
  const r = await sql("SELECT mint, last_checked FROM watched_tokens ORDER BY watchers DESC, added_at ASC", []);
  const due = (r?.rows || []).filter((w) => shardOf(w.mint, SHARDS) === shard && (!w.last_checked || Date.now() - Date.parse(w.last_checked) > RECHECK_MS)).map((w) => w.mint);
  const done = [], failed = [], skipped = [];
  for (const mint of due) {
    if (Date.now() - started > budget) { skipped.push(mint); continue; }
    try { const s = await takeSnapshot(mint); await saveSnapshot(s, "cron"); done.push(mint); }
    catch (e) { failed.push(mint); log("warn", "cron.snapshot_failed", { mint: mint.slice(0, 6), reason: String(e?.message || e).slice(0, 40) }); }
  }
  return { shard, due: due.length, recorded: done.length, failed: failed.length, deferred: skipped.length, ms: Date.now() - started };
}
