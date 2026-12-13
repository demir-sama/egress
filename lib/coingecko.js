/**
 * Data layer: composes CoinGecko (and, in Demo mode, Solana RPC) calls into what the app
 * needs, with recorded-snapshot fallback for the demo wallet. No presentation logic here;
 * analysis lives in egress.js.
 */
import seed from "../data/seed.json";
import { cgGet, dataPath, backupAvailable, cachedAt } from "./cg-client.js";
import { log } from "./log.js";
import { walletTokenAccounts, mintDecimals, mintAccounts, largestHolders } from "./solana-rpc.js";
import { holderSplitFromChain, mergeHolders, needsHolderRead } from "./holders-onchain.js";
import { parseMintAccount, mergeAuthorities, needsChainRead } from "./mint-authority.js";
import { analyzeWallet, analyzeHolding, summarizeTrades, pickMainPool } from "./egress.js";
import { quoteToUsdc, toRaw } from "./jupiter.js";
import { liveOrSample } from "./fallback.js";
import { withQuotedSafeSell } from "./safe-sell.js";
import { summarizeTrend } from "./trend.js";
import { coverageOf, poolPrice } from "./recoverable.js";
export { summarizeTrend };

/** Live Jupiter quotes for the N largest holdings. */
export const QUOTE_LIMIT = 10;

export const DEMO_WALLET = seed.wallet;
/** Token info + pools are fetched for the largest N non-native holdings (credit budget). */
export const LOCK_CHECK_LIMIT = 12;
/**
 * Free Demo plan: 100 calls/min and about 10,000 credits a month (1 credit per call), so lock and
 * crowd checks (3 calls per token: info, pools, pool trades) cover fewer tokens and mints priced are capped.
 */
export const DEMO_LOCK_CHECK_LIMIT = 8;
export const DEMO_PRICE_LIMIT = 90;
const NATIVE = "11111111111111111111111111111111";
const WSOL = "So11111111111111111111111111111111111111112";
/** Common mints priced first in Demo mode when a wallet has more than DEMO_PRICE_LIMIT mints. */
const PRIORITY = new Set([WSOL, "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB"]);

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/** @param {unknown} a */
export function isSolanaAddress(a) { return typeof a === "string" && SOLANA_ADDRESS.test(a); }

/**
 * When CoinGecko returns null for a freeze or mint authority, read the mint account from Solana (both token programs)
 * and fill in only the null fields, labelled as on-chain. A failed read leaves them null (never counted as safe).
 * @param {Record<string, any>} infos mint -> CoinGecko info response @returns {Promise<Record<string, any>>}
 */
export async function withChainAuthorities(infos) {
  const need = needsChainRead(infos);
  const needH = needsHolderRead(infos);
  if (!need.length && !needH.length) return infos;
  const wait = (p, empty) => Promise.race([p, new Promise((r) => setTimeout(() => r(empty), 4000))]).catch(() => empty);
  // Holder split from Solana when CoinGecko has none: the 20 largest token accounts + supply (capped at 6 mints per check).
  const [accs, holders] = await Promise.all([
    need.length ? wait(mintAccounts(need), {}) : {},
    Promise.all(needH.slice(0, 6).map((m) => wait(largestHolders(m), null).then((v) => [m, v]))),
  ]);
  const at = new Date().toISOString();
  const out = { ...infos };
  for (const m of need) { const a = /** @type {any} */ (accs)[m]; if (a) out[m] = mergeAuthorities(out[m], parseMintAccount(a.data, a.owner), at); }
  for (const [m, v] of /** @type {any[]} */ (holders)) if (v) out[m] = mergeHolders(out[m], holderSplitFromChain(v.largest, v.supply), at);
  return out;
}

/** @param {string[]} list */
async function lockData(list) {
  const entries = await Promise.all(list.map(async (mint) => {
    const [info, pools] = await Promise.all([
      cgGet("/onchain/networks/solana/tokens/" + mint + "/info").catch(() => null),
      cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1").catch(() => null),
    ]);
    return [mint, { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null, ...(await crowdFor(mint, pools)) }];
  }));
  const infos = await withChainAuthorities(Object.fromEntries(entries.map(([m, v]) => [m, v.info])));
  return Object.fromEntries(entries.map(([m, v]) => [m, { ...v, info: infos[m] }]));
}

/** Crowd check for native SOL, read from the wrapped-SOL token's main pool (shares cache with the SOL token row). */
async function nativeExtras() {
  const pools = await cgGet("/onchain/networks/solana/tokens/" + WSOL + "/pools?page=1").catch(() => null);
  return { ...(await crowdFor(WSOL, pools)) };
}

/** Crowd check input: the main pool's recent trades, oriented to this token. @param {string} mint @param {object|null} pools */
export async function crowdFor(mint, pools) {
  const main = pickMainPool(pools);
  if (!main) return {};
  try {
    const crowd = await cgGet("/onchain/networks/solana/pools/" + main.address + "/trades?token=" + mint);
    return { crowd, crowdPool: main };
  } catch { return { crowdPool: main, crowdError: true }; }
}

/** Jupiter sell quotes for the largest holdings. @param {any[]} rows balance rows */
async function quotesFor(rows) {
  const top = [...rows].sort((a, b) => Number(b.value_usd) - Number(a.value_usd)).slice(0, QUOTE_LIMIT);
  const out = await Promise.all(top.map(async (h) => [h.address, await quoteToUsdc(h.address, h.balance_raw || toRaw(h.balance, h.decimals ?? 0))]));
  return Object.fromEntries(out);
}

/** Merge per-mint extras. @param {Record<string,any>} a @param {Record<string,any>} q */
function merge(a, q) {
  const out = { ...a };
  for (const [k, v] of Object.entries(q)) out[k] = { ...(out[k] || {}), quote: v };
  return out;
}

/** Full plan: one wallet-balances call, then locks for the largest tokens. @param {string} address */
async function proWallet(address) {
  const balances = await cgGet("/onchain/wallets/" + address + "/balances?networks=solana&per_page=100&value_usd_min=1", { tier: "pro" });
  const list = (balances?.data?.attributes?.balances || [])
    .filter((h) => h.token_type !== "native" && Number(h.value_usd) >= 1)
    .slice(0, LOCK_CHECK_LIMIT).map((h) => h.address);
  const all = balances?.data?.attributes?.balances || [];
  const rows = all.filter((h) => Number(h.value_usd) >= 1);
  const hasNative = rows.some((h) => h.token_type === "native");
  const [locks, quotes, nat] = await Promise.all([lockData(list), quotesFor(rows), hasNative ? nativeExtras() : {}]);
  if (hasNative) locks[NATIVE] = nat;
  return withCoverage({ tier: "pro", lockLimit: LOCK_CHECK_LIMIT, quoteLimit: QUOTE_LIMIT, cap: BALANCES_CAP, capped: all.length >= BALANCES_CAP, limits: [], ...analyzeWallet(balances, merge(locks, quotes)) });
}

/** CoinGecko's wallet balances endpoint returns at most this many tokens (per_page=100). */
export const BALANCES_CAP = 100;

/** Attach the plain coverage notes (what the check did and did not cover). @param {any} w */
function withCoverage(w) { return { ...w, coverage: coverageOf(w) }; }

/** @param {any[]} arr @param {number} n */
const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/**
 * Demo plan: holdings from Solana RPC, prices and liquidity from CoinGecko's onchain simple
 * price (30 addresses per call on Demo), metadata from the multi-token endpoint.
 * Builds the same shape as the wallet-balances response so the engine is unchanged.
 * @param {string} address
 */
async function demoWallet(address) {
  const owned = await walletTokenAccounts(address);
  const { lamports } = owned;
  const total = owned.mints.length;
  // The shared demo wallet is a busy trading wallet (thousands of token accounts). On the free plan, where every
  // call costs a credit, it prices the holdings recorded in the snapshot instead of an arbitrary first 90.
  const demoMints = address === DEMO_WALLET ? new Set(seed.balances.data.attributes.balances.map((b) => b.address)) : null;
  const mints = demoMints ? owned.mints.filter((m) => demoMints.has(m.mint)) : owned.mints;
  const ordered = [...mints].sort((a, b) => Number(PRIORITY.has(b.mint)) - Number(PRIORITY.has(a.mint)));
  const priced = ordered.slice(0, DEMO_PRICE_LIMIT);
  const ids = [...new Set([WSOL, ...priced.map((m) => m.mint)])];
  const groups = chunks(ids, 30);
  const [prices, metas, decimals] = await Promise.all([
    Promise.all(groups.map((g) => cgGet("/onchain/simple/networks/solana/token_price/" + g.join(",") + "?include_total_reserve_in_usd=true").catch(() => null))),
    Promise.all(groups.map((g) => cgGet("/onchain/networks/solana/tokens/multi/" + g.join(",")).catch(() => null))),
    mintDecimals(priced.map((m) => m.mint)),
  ]);
  /** @type {Record<string,string>} */ const price = {};
  /** @type {Record<string,string>} */ const reserve = {};
  for (const p of prices) { Object.assign(price, p?.data?.attributes?.token_prices || {}); Object.assign(reserve, p?.data?.attributes?.total_reserve_in_usd || {}); }
  /** @type {Record<string, any>} */ const meta = {};
  for (const m of metas) for (const d of m?.data || []) meta[d.attributes?.address] = d.attributes;
  const rows = [];
  const solPrice = Number(price[WSOL]);
  if (lamports > 0 && solPrice) {
    const bal = lamports / 1e9;
    rows.push({ address: NATIVE, token_type: "native", symbol: "SOL", name: "Solana", coingecko_coin_id: "solana", decimals: 9, balance_raw: String(lamports), balance: String(bal), price_usd: String(solPrice), value_usd: String(bal * solPrice), total_reserve_in_usd: reserve[WSOL] || null });
  }
  let unpriced = 0;
  for (const { mint, raw } of priced) {
    const p = Number(price[mint]); const dec = meta[mint]?.decimals ?? decimals[mint];
    if (!p || dec == null) { unpriced++; continue; }
    const bal = Number(raw) / 10 ** dec;
    const md = meta[mint] || {};
    rows.push({ address: mint, token_type: "spl", decimals: dec, balance_raw: String(raw), symbol: md.symbol || mint.slice(0, 4) + "…", name: md.name || "Unknown token", coingecko_coin_id: md.coingecko_coin_id || null, balance: String(bal), price_usd: String(p), value_usd: String(bal * p), total_reserve_in_usd: reserve[mint] ?? md.total_reserve_in_usd ?? null });
  }
  rows.sort((a, b) => Number(b.value_usd) - Number(a.value_usd));
  const balances = { data: { attributes: { balances: rows.filter((r) => Number(r.value_usd) >= 1).slice(0, 100) } } };
  const lockList = balances.data.attributes.balances.filter((h) => h.token_type !== "native").slice(0, DEMO_LOCK_CHECK_LIMIT).map((h) => h.address);
  const limits = ["Running on CoinGecko's free Demo plan: holdings are read from Solana RPC and priced through CoinGecko.", "Freeze, mint, holder and crowd checks cover the " + DEMO_LOCK_CHECK_LIMIT + " largest tokens (12 on the Analyst plan)."];
  if (demoMints) limits.push("This demo wallet has " + total.toLocaleString("en-US") + " token accounts with a balance, so the free plan prices its " + mints.length + " recorded holdings. Tokens CoinGecko can't price are not shown.");
  else if (total > DEMO_PRICE_LIMIT) limits.push("This wallet has " + total.toLocaleString("en-US") + " token accounts with a balance; the first " + DEMO_PRICE_LIMIT + " (common tokens first) were priced.");
  if (unpriced > 0) limits.push(unpriced + " token" + (unpriced > 1 ? "s" : "") + " in this wallet had no CoinGecko price, so " + (unpriced > 1 ? "they are" : "it is") + " left out of both totals.");
  const hasNative = balances.data.attributes.balances.some((h) => h.token_type === "native");
  const [locks, quotes, nat] = await Promise.all([lockData(lockList), quotesFor(balances.data.attributes.balances), hasNative ? nativeExtras() : {}]);
  if (hasNative) locks[NATIVE] = nat;
  return withCoverage({ tier: "demo", lockLimit: DEMO_LOCK_CHECK_LIMIT, quoteLimit: QUOTE_LIMIT, cap: BALANCES_CAP, capped: false, limits, ...analyzeWallet(balances, merge(locks, quotes)) });
}

/** @param {string} address */
export async function liveWallet(address) {
  if (dataPath() !== "demo") return proWallet(address);
  try { return await demoWallet(address); }
  catch (e) {
    // Demo failed (rate limit, no credits, RPC trouble): the Analyst plan answers instead, until it ends on 31 Dec.
    if (!backupAvailable()) throw e;
    log("warn", "wallet.demo_failed_using_backup", { status: e?.status ?? null, reason: String(e?.message || e).slice(0, 60) });
    return proWallet(address);
  }
}

export function seededWallet() {
  const tokens = { ...seed.tokens };
  for (const [m, v] of Object.entries(seed.crowd || {})) tokens[m] = { ...(tokens[m] || {}), ...v };
  return withCoverage({ tier: "snapshot", lockLimit: LOCK_CHECK_LIMIT, quoteLimit: QUOTE_LIMIT, cap: BALANCES_CAP, capped: false, limits: ["This is a recorded sample from " + seed.capturedAt.slice(0, 10) + ", not today's prices."], ...analyzeWallet(seed.balances, merge(tokens, seed.quotes || {})), capturedAt: seed.capturedAt });
}

/** How long the demo wallet waits for live data before it shows the recorded sample instead. */
export const DEMO_LIVE_TIMEOUT_MS = 9000;

/** The recorded snapshot as an API response. Always labelled source "snapshot" with its capture time. */
export function sampleWallet(note = "This is the recorded sample, not live data.") {
  return { source: "snapshot", note, ...seededWallet() };
}

/**
 * Live analysis. The demo wallet never fails or hangs: on an error or after DEMO_LIVE_TIMEOUT_MS it
 * returns the recorded snapshot, labelled as such. Other wallets throw so the UI can say what went wrong.
 * @param {string} address
 */
export async function walletWithFallback(address) {
  const live = async () => withQuotedSafeSell({ source: "live", fetchedAt: new Date().toISOString(), ...(await liveWallet(address)) });
  if (address !== DEMO_WALLET) return live();
  const res = await liveOrSample(live, () => sampleWallet("Live data was unavailable, so this is the recorded sample."), DEMO_LIVE_TIMEOUT_MS);
  return res.value;
}

/** @param {string} mint */
export async function trendFor(mint) {
  try {
    const main = pickMainPool(await cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1"));
    if (!main) return null;
    const j = await cgGet("/onchain/networks/solana/pools/" + main.address + "/ohlcv/day?limit=15&currency=usd&token=" + mint);
    const t = summarizeTrend(j?.data?.attributes?.ohlcv_list);
    return t ? { ...t, pool: main.name || null } : null;
  } catch { return null; }
}

/** @param {string} mint @param {number} positionUsd */
export async function tokenTrades(mint, positionUsd) {
  const [res, trend] = await Promise.all([tokenTradesOnly(mint, positionUsd), trendFor(mint)]);
  return { ...res, trend };
}

/**
 * One token, priced the same way in every view (pre-buy check, token check, Blink): CoinGecko's token price, or, when
 * CoinGecko gives no token-level price, the price in its deepest pool (labelled price_source "pool").
 * @param {string} mint
 */
export async function tokenRow(mint) {
  const [tok, cgInfo, pools] = await Promise.all([
    cgGet("/onchain/networks/solana/tokens/" + mint),
    cgGet("/onchain/networks/solana/tokens/" + mint + "/info").catch(() => null),
    cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1").catch(() => null),
  ]);
  const info = cgInfo ? (await withChainAuthorities({ [mint]: cgInfo }))[mint] : null;
  const a = tok?.data?.attributes || {};
  let price = Number(a.price_usd), price_source = "token", price_pool = null;
  if (!(price > 0)) {
    const pp = poolPrice(pools, mint);
    if (pp) { price = pp.price; price_source = "pool"; price_pool = pp.pool; } else { price_source = null; }
  }
  const row = { cg_fetched_at: cachedAt("/onchain/networks/solana/tokens/" + mint), address: mint, token_type: "spl", symbol: a.symbol, name: a.name, decimals: a.decimals, coingecko_coin_id: a.coingecko_coin_id || null, price_usd: price > 0 ? String(price) : null, price_source, price_pool, total_reserve_in_usd: a.total_reserve_in_usd ?? null, volume_usd_h24: a.volume_usd?.h24 ?? null };
  return { row, info, pools };
}

/** @param {string} mint @param {number} positionUsd */
async function tokenTradesOnly(mint, positionUsd) {
  try {
    // The per-token trades endpoint is Analyst-only. On the free plan the same sells come from the
    // main pool's trades, which the Crowd check already fetched (cached, so no extra credits).
    let body;
    if (dataPath() === "demo") {
      const main = pickMainPool(await cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1"));
      if (!main) throw Object.assign(new Error("no_pool"), { status: 404 });
      body = await cgGet("/onchain/networks/solana/pools/" + main.address + "/trades?token=" + mint);
    } else body = await cgGet("/onchain/networks/solana/tokens/" + mint + "/trades");
    return { source: "live", ...summarizeTrades(body, positionUsd) };
  } catch (e) {
    const rec = seed.trades?.[mint];
    if (rec) return { source: "snapshot", capturedAt: seed.tradesCapturedAt, ...summarizeTrades(rec, positionUsd) };
    throw e;
  }
}

/**
 * Token check before buying: what if you held $usd of this token? Same engine, same doors.
 * @param {string} mint @param {number} usd
 */
export async function checkToken(mint, usd) {
  // One engine for every token check: the same path as "Check before you buy" (lib/prebuy-data.js).
  const { tokenCheck } = await import("./prebuy-data.js");
  return tokenCheck(mint, usd);
}
