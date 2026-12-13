/**
 * Check before you buy: data layer. Resolves a name, symbol or address to a Solana mint (CoinGecko onchain search),
 * then prices the round trip with CoinGecko pool data and, when they answer, two read-only Jupiter quotes.
 * The demo token never fails: live first, the recorded sample (labelled) after 9 s or an error.
 */
import seed from "../data/seed.json";
import { cgGet } from "./cg-client.js";
import { analyzeHolding, CANONICAL } from "./egress.js";
import { crowdFor, trendFor, isSolanaAddress, tokenRow } from "./coingecko.js";
import { quoteFromUsdc, quoteToUsdc } from "./jupiter.js";
import { liveOrSample } from "./fallback.js";
import { modelRoundTrip, quotedRoundTrip, prebuyLight, prebuyReasons, roundTripLine, safeBuy, safeBuyFrom, rankSearch, confidenceOf } from "./prebuy.js";
import { quoteRungs } from "./ladder-quotes.js";
import { sizes, buildLadder, ladderSafeBuy } from "./ladder.js";

/** The simulator quotes ride along with the check, but never hold it up for long: after this the check answers without them. */
export const LADDER_WAIT_MS = 6000;

/** The seeded demo token: CBUCKS, the trapped token from the demo wallet. */
export const DEMO_TOKEN = "DtcicPCKTKeAh7TDEzTym3hXeoHAoMiBdYJhMYxZpump";
export const DEMO_AMOUNT = 2000;
const NATIVE = "11111111111111111111111111111111";

export class NotFoundError extends Error {}

/** @param {string} q mint, "demo", a well-known ticker, or a name/symbol to search */
export async function resolveToken(q) {
  const s = q.trim();
  if (s.toLowerCase() === "demo") return { mint: DEMO_TOKEN, matches: [] };
  if (isSolanaAddress(s)) return { mint: s === NATIVE ? CANONICAL.SOL : s, matches: [] };
  const up = s.toUpperCase();
  if (CANONICAL[up]) return { mint: CANONICAL[up], matches: [] };
  const body = await cgGet("/onchain/search/pools?query=" + encodeURIComponent(s) + "&network=solana&include=base_token,quote_token&page=1");
  const ranked = rankSearch(body, s);
  if (!ranked.length) throw new NotFoundError("Couldn't find a Solana token called \"" + s + "\" on CoinGecko. Try pasting its address.");
  return { mint: ranked[0].mint, matches: ranked.slice(0, 4) };
}

/**
 * When each key figure was fetched, and from where (for the data-freshness line). Only real timestamps; a source
 * that wasn't used is left out. @returns {{source: string, what: string, at: string}[]}
 */
export function freshnessOf({ row, info, sellQuote, ladder, source, fetchedAt }) {
  if (source === "snapshot") return [{ source: "Recorded sample", what: "all figures", at: fetchedAt }];
  const out = [];
  out.push({ source: "CoinGecko", what: "price and pools", at: row?.cg_fetched_at || fetchedAt });
  const qAt = sellQuote?.ok && sellQuote.at ? sellQuote.at : ladder?.rows?.find((r) => r.basis === "quote" && r.at)?.at || null;
  if (qAt) out.push({ source: "Jupiter quote", what: "what a sale returns", at: qAt });
  const a = info?.data?.attributes || {};
  const chainAt = a.authority_read_at || (a.holders?.source === "solana" ? a.holders.last_updated : null);
  if (chainAt) out.push({ source: "Solana on-chain", what: [a.authority_read_at && "freeze and mint authority", a.holders?.source === "solana" && "holder split"].filter(Boolean).join(", "), at: chainAt });
  return out;
}

/** Assemble the answer from engine pieces. */
function answer({ mint, V, row, info, pools, crowd, trend, rtQuote, sellQuote, source, fetchedAt, matches, impliedPrice = null, ladder = null }) {
  const price = Number(row.price_usd);
  const priceNote = row.price_source === "pool" ? "CoinGecko shows no token-level price for it, so this uses the price in its deepest pool" + (row.price_pool ? " (" + row.price_pool + ")" : "") + ". Treat it with extra care." : null;
  if (!(price > 0)) {
    return { source, fetchedAt, mint, usd: V, priced: false, symbol: row.symbol || "?", name: row.name || "", light: "grey", line: "", reasons: prebuyReasons(null, null, null), roundTrip: null, safeBuy: null, trend: trend || null, holding: null, matches };
  }
  const rt = rtQuote || modelRoundTrip(V, row.total_reserve_in_usd);
  const held = { ...row, value_usd: String(rt.hold), balance: String(rt.hold / price) };
  const h = analyzeHolding(held, { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null, ...crowd, quote: sellQuote || undefined, impliedPrice }, Date.now());
  const roundTrip = h.verdict === "unknown" && !rtQuote ? null : rt;
  const conf = confidenceOf({ roundTrip, priceSource: row.price_source, safety: h.safety });
  // Biggest easy buy: from the simulator's live quotes when they decide it, else the pool-size estimate (kept as the fallback and shown alongside).
  const sb = safeBuyFrom(safeBuy(h), h.sellableBasis, ladder ? ladderSafeBuy(ladder.rows) : null);
  return {
    source, fetchedAt, mint, usd: V, priced: true, symbol: h.symbol, name: h.name,
    light: prebuyLight(h, roundTrip, trend), line: roundTripLine(roundTrip), reasons: prebuyReasons(h, roundTrip || rt, trend),
    roundTrip, safeBuy: sb.usd, safeBuyDetail: sb, ladder, trend: trend || null, holding: { ...h, trend: trend || null }, matches, priceSource: row.price_source || "token", priceNote,
    // confidence = the price-quote reading only; safety checks are reported apart so one never hides the other.
    confidence: conf.price, safetyChecks: { status: conf.safety, missing: conf.safetyMissing }, safeBuyBasis: sb.basis,
    freshness: freshnessOf({ row, info, sellQuote, ladder, source, fetchedAt }),
  };
}

/** Live check. @param {string} mint @param {number} V @param {any[]} matches */
async function liveCheck(mint, V, matches = []) {
  const { row, info, pools } = await tokenRow(mint);
  const a = { decimals: row.decimals };
  const price = Number(row.price_usd);
  const [crowd, trend, buy] = await Promise.all([crowdFor(mint, pools), trendFor(mint), price > 0 ? quoteFromUsdc(mint, V) : Promise.resolve(null)]);
  let rtQuote = null, sellQuote = null, impliedPrice = null;
  // Sell simulator sizes. Custom size = what the buy would be worth.
  const boughtUsd = buy?.ok && a.decimals != null ? (Number(buy.outRaw) / 10 ** Number(a.decimals)) * price : null;
  const holdUsd = boughtUsd > 0 ? boughtUsd : modelRoundTrip(V, row.total_reserve_in_usd)?.hold || V;
  const custom = Math.min(1e7, Math.round(holdUsd * 100) / 100);
  const list = sizes(custom);
  // Asked after the round-trip quotes (not alongside), so the round trip gets Jupiter's keyless rate limit first.
  const ladderQ = () => price > 0 && a.decimals != null
    ? Promise.race([quoteRungs(mint, list, price, a.decimals), new Promise((r) => setTimeout(() => r(null), LADDER_WAIT_MS))]).catch(() => null)
    : Promise.resolve(null);
  if (buy?.ok && a.decimals != null) {
    const sell = await quoteToUsdc(mint, buy.outRaw);
    sellQuote = sell;
    const bought = Number(buy.outRaw) / 10 ** Number(a.decimals);
    if (bought > 0) impliedPrice = V / bought;
    if (sell.ok) rtQuote = quotedRoundTrip(V, (Number(buy.outRaw) / 10 ** Number(a.decimals)) * price, sell.outUsd);
  } else if (buy && !buy.ok && buy.reason === "no_route") sellQuote = { ok: false, reason: "no_route" };
  const lq = /** @type {any} */ (await ladderQ());
  const fetchedAt = new Date().toISOString();
  const ladder = lq ? buildLadder({ mint, row, source: "live", fetchedAt, custom, list, quotes: lq.quotes, limited: lq.limited }) : null;
  return answer({ mint, V, row, info, pools, crowd, trend, rtQuote, sellQuote, source: "live", fetchedAt, matches, impliedPrice, ladder });
}

/** Recorded sample for the demo token (seed captured with the demo wallet). Labelled, never passed off as live. @param {number} V */
export function sampleCheck(V) {
  const row = seed.balances.data.attributes.balances.find((b) => b.address === DEMO_TOKEN);
  const t = seed.tokens[DEMO_TOKEN] || {};
  const c = seed.crowd?.[DEMO_TOKEN] || {};
  return { ...answer({ mint: DEMO_TOKEN, V, row, info: t.info || null, pools: t.pools || null, crowd: c, trend: null, rtQuote: null, sellQuote: null, source: "snapshot", fetchedAt: seed.capturedAt, matches: [] }), note: "Live data was unavailable, so this is the recorded sample from " + seed.capturedAt.slice(0, 10) + ". It is not today's price." };
}

/**
 * Token check in the wallet-holding shape (/api/check, Blink): the same engine and answer as prebuyCheck, so the two
 * can't disagree. The holding is what you'd hold after buying $usd. @param {string} mint @param {number} usd
 */
export async function tokenCheck(mint, usd) {
  const r = await prebuyCheck(mint, usd);
  const price = r.holding?.priceUsd || 0;
  return { source: r.source, fetchedAt: r.fetchedAt, usd, amount: r.roundTrip && price ? r.roundTrip.hold / price : 0, priced: r.priced, holding: r.holding, light: r.light, roundTrip: r.roundTrip };
}

/** @param {string} q @param {number} V */
export async function prebuyCheck(q, V) {
  const { mint, matches } = await resolveToken(q);
  if (mint === DEMO_TOKEN) return (await liveOrSample(() => liveCheck(mint, V, matches), () => sampleCheck(V), 9000)).value;
  return liveCheck(mint, V, matches);
}
