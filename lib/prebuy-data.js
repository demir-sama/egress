/**
 * Check before you buy: data layer. Resolves a name, symbol or address to a Solana mint (CoinGecko onchain search),
 * then prices the round trip with CoinGecko pool data and, when they answer, two read-only Jupiter quotes.
 * The demo token never fails: live first, the recorded sample (labelled) after 9 s or an error.
 */
import seed from "../data/seed.json";
import { cgGet } from "./cg-client.js";
import { analyzeHolding, CANONICAL } from "./egress.js";
import { crowdFor, trendFor, isSolanaAddress } from "./coingecko.js";
import { quoteFromUsdc, quoteToUsdc } from "./jupiter.js";
import { liveOrSample } from "./fallback.js";
import { modelRoundTrip, quotedRoundTrip, prebuyLight, prebuyReasons, roundTripLine, safeBuy, rankSearch } from "./prebuy.js";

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

/** Assemble the answer from engine pieces. */
function answer({ mint, V, row, info, pools, crowd, trend, rtQuote, sellQuote, source, fetchedAt, matches }) {
  const price = Number(row.price_usd);
  if (!(price > 0)) {
    return { source, fetchedAt, mint, usd: V, priced: false, symbol: row.symbol || "?", name: row.name || "", light: "grey", line: "", reasons: prebuyReasons(null, null, null), roundTrip: null, safeBuy: null, trend: trend || null, holding: null, matches };
  }
  const rt = rtQuote || modelRoundTrip(V, row.total_reserve_in_usd);
  const held = { ...row, value_usd: String(rt.hold), balance: String(rt.hold / price) };
  const h = analyzeHolding(held, { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null, ...crowd, quote: sellQuote || undefined }, Date.now());
  const roundTrip = h.verdict === "unknown" && !rtQuote ? null : rt;
  return {
    source, fetchedAt, mint, usd: V, priced: true, symbol: h.symbol, name: h.name,
    light: prebuyLight(h, roundTrip, trend), line: roundTripLine(roundTrip), reasons: prebuyReasons(h, roundTrip || rt, trend),
    roundTrip, safeBuy: safeBuy(h), trend: trend || null, holding: { ...h, trend: trend || null }, matches,
  };
}

/** Live check. @param {string} mint @param {number} V @param {any[]} matches */
async function liveCheck(mint, V, matches = []) {
  const [tok, info, pools] = await Promise.all([
    cgGet("/onchain/networks/solana/tokens/" + mint),
    cgGet("/onchain/networks/solana/tokens/" + mint + "/info").catch(() => null),
    cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1").catch(() => null),
  ]);
  const a = tok?.data?.attributes || {};
  const row = { address: mint, token_type: "spl", symbol: a.symbol, name: a.name, decimals: a.decimals, coingecko_coin_id: a.coingecko_coin_id || null, price_usd: a.price_usd, total_reserve_in_usd: a.total_reserve_in_usd ?? null };
  const price = Number(a.price_usd);
  const [crowd, trend, buy] = await Promise.all([crowdFor(mint, pools), trendFor(mint), price > 0 ? quoteFromUsdc(mint, V) : Promise.resolve(null)]);
  let rtQuote = null, sellQuote = null;
  if (buy?.ok && a.decimals != null) {
    const sell = await quoteToUsdc(mint, buy.outRaw);
    sellQuote = sell;
    if (sell.ok) rtQuote = quotedRoundTrip(V, (Number(buy.outRaw) / 10 ** Number(a.decimals)) * price, sell.outUsd);
  } else if (buy && !buy.ok && buy.reason === "no_route") sellQuote = { ok: false, reason: "no_route" };
  return answer({ mint, V, row, info, pools, crowd, trend, rtQuote, sellQuote, source: "live", fetchedAt: new Date().toISOString(), matches });
}

/** Recorded sample for the demo token (seed captured with the demo wallet). Labelled, never passed off as live. @param {number} V */
export function sampleCheck(V) {
  const row = seed.balances.data.attributes.balances.find((b) => b.address === DEMO_TOKEN);
  const t = seed.tokens[DEMO_TOKEN] || {};
  const c = seed.crowd?.[DEMO_TOKEN] || {};
  return { ...answer({ mint: DEMO_TOKEN, V, row, info: t.info || null, pools: t.pools || null, crowd: c, trend: null, rtQuote: null, sellQuote: null, source: "snapshot", fetchedAt: seed.capturedAt, matches: [] }), note: "Live data was unavailable, so this is the recorded sample from " + seed.capturedAt.slice(0, 10) + ". It is not today's price." };
}

/** @param {string} q @param {number} V */
export async function prebuyCheck(q, V) {
  const { mint, matches } = await resolveToken(q);
  if (mint === DEMO_TOKEN) return (await liveOrSample(() => liveCheck(mint, V, matches), () => sampleCheck(V), 9000)).value;
  return liveCheck(mint, V, matches);
}
