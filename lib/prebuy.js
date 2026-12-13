/**
 * Check before you buy: pure maths and wording (no I/O). Same pool model as the exit engine (egress.js):
 * constant-product over the token side of its pools (CoinGecko's total_reserve_in_usd, not halved), buy then sell, or real Jupiter quotes when they came back.
 * "Round trip" = put in $V today, sell what you got straight back at today's prices.
 */
import { THRESHOLDS, estimateExit } from "./egress.js";
import { usd, pct } from "../components/format.js";

/** Verdict cut-offs for the round trip, shared with the README and tests. */
export const PREBUY = Object.freeze({ greenMaxLoss: THRESHOLDS.walkMaxSlip, amberMaxLoss: THRESHOLDS.squeezeMaxSlip, narrowingDrop: -0.3, maxUsd: 10_000_000, minUsd: 1 });

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/**
 * Model round trip from pool size: the buy moves the price up, the sale moves it down.
 * @param {number} V dollars put in @param {number} reserveUsd total money in the token's pools
 */
export function modelRoundTrip(V, reserveUsd) {
  const put = Math.max(0, num(V));
  const T = Math.max(0, num(reserveUsd)); // CoinGecko's token total already counts the token's side only (see estimateExit)
  if (put <= 0) return null;
  const buyCost = T > 0 ? put / (T + put) : 1;
  const hold = put * (1 - buyCost);
  const sell = estimateExit(hold, num(reserveUsd));
  const getBack = hold * (1 - sell.slip);
  return { put, hold, getBack, lost: put - getBack, lostPct: 1 - getBack / put, buyCost, sellCost: sell.slip, basis: "estimate" };
}

/**
 * Round trip from two real Jupiter quotes: USDC -> token, then those tokens -> USDC.
 * @param {number} V @param {number} holdUsd tokens bought, valued at CoinGecko's price @param {number} backUsd USDC from the sell quote
 */
export function quotedRoundTrip(V, holdUsd, backUsd) {
  const put = num(V), hold = Math.max(0, num(holdUsd)), getBack = Math.max(0, num(backUsd));
  if (put <= 0) return null;
  return { put, hold, getBack, lost: put - getBack, lostPct: 1 - getBack / put, buyCost: Math.max(0, 1 - hold / put), sellCost: hold > 0 ? Math.max(0, 1 - getBack / hold) : 1, basis: "quote" };
}

/** @typedef {"green"|"amber"|"red"|"grey"} Light */
export const LIGHT = Object.freeze({
  green: { label: "Green · easy way out", short: "Green", door: "walk" },
  amber: { label: "Amber · costly way out", short: "Amber", door: "squeeze" },
  red: { label: "Red · hard to get out", short: "Red", door: "stuck" },
  grey: { label: "Grey · can't tell", short: "Grey", door: "unknown" },
});

/**
 * Green, amber or red. @param {any} h holding from analyzeHolding (the position you'd hold)
 * @param {ReturnType<typeof modelRoundTrip>} rt @param {{volChange:number|null}|null} _trend @returns {Light}
 */
export function prebuyLight(h, rt, _trend) {
  if (!rt || !h || h.verdict === "unknown") return "grey";
  if (h.verdict === "stuck" || rt.lostPct > PREBUY.amberMaxLoss) return "red";
  // The trading trend is shown as a reason, not used to colour the light: weekly volume swings a lot even on deep tokens.
  if (rt.lostPct > PREBUY.greenMaxLoss || h.verdict === "squeeze" || h.flags.some((f) => f.level === "amber")) return "amber";
  return "green";
}

/** The big sentence. @param {ReturnType<typeof modelRoundTrip>} rt */
export function roundTripLine(rt) {
  if (!rt) return "";
  const gone = rt.lostPct <= 0.0005 ? "almost nothing" : pct(rt.lostPct);
  return "Put in " + usd(rt.put) + ", and if you sold today you'd get back about " + usd(Math.round(rt.getBack * 100) / 100) + ". That's " + gone + " gone just getting in and out.";
}

const RED = {
  impostor: (h) => "It uses the name " + String(h.symbol || "").toUpperCase() + " but is not the real one. Copies like this are usually worth little or nothing.",
  noroute: () => "Jupiter, the swap service most Solana wallets use, found no way to sell it right now.",
  honeypot: () => "It is flagged as a trap: buying works, but selling may not.",
  freeze: () => "Its creator can freeze your tokens, so you might not be able to sell.",
  thin: () => "Almost no money sits in its trading pools (under $1,000), so there is very little room to sell. That makes it hard to sell, not necessarily a scam.",
};
const AMBER = {
  freeze: "Its creator can freeze tokens. You can sell today, but that could change.",
  mint: "Its creator can still make more of it, which can push the price down.",
  concentration: "A few wallets hold most of it. If they sell, the price can drop fast.",
  young: "It started trading less than 7 days ago, so there is little history to trust.",
  refprice: "CoinGecko's prices for it disagree, so the dollar figures (and what you'd get back) are uncertain.",
  "crowd-empty": "Hardly anyone trades it, so there may be few buyers when you want out.",
  "crowd-party": "Only a small group of wallets trades it, so there may be few buyers when you want out.",
};

/**
 * Up to four plain reasons a newcomer can follow. Only numbers the engine already has.
 * @param {any} h @param {ReturnType<typeof modelRoundTrip>} rt @param {any} trend
 */
export function prebuyReasons(h, rt, trend) {
  const out = [];
  if (!h || !rt) return ["CoinGecko has no price for it, so Egress can't work out what you'd get back. Don't buy what nobody can price."];
  if (h.verdict === "unknown") out.push("CoinGecko has no figure for how much money sits in its trading pools, and no live quote came back.");
  for (const f of h.flags.filter((x) => x.level === "red")) out.push(RED[f.code] ? RED[f.code](h) : f.text.replace(/\.?$/, "."));
  if (h.verdict !== "unknown") {
    if (rt.lostPct > PREBUY.amberMaxLoss) out.push("CoinGecko counts about " + usd(h.reserve) + " of liquidity for it across its pools. A " + usd(rt.put) + " buy pushes the price up, and selling pushes it back down, so you pay twice.");
    else if (rt.lostPct > PREBUY.greenMaxLoss) out.push("Your buy and your sale would each move the price a little. A smaller buy loses less.");
    else out.push("There is plenty of money in its pools for a buy this size, so the price barely moves.");
  }
  for (const f of h.flags.filter((x) => x.level === "amber")) if (AMBER[f.code]) out.push(AMBER[f.code]);
  const ch = trend?.volChange;
  if (ch != null && ch <= PREBUY.narrowingDrop) out.push("Trading in its main pool fell " + Math.round(-ch * 100) + "% compared with the week before. That is trading activity, not exit cost: the sell quotes above show the exit today.");
  else if (ch != null && ch >= 0.1) out.push("Trading in its main pool rose " + Math.round(ch * 100) + "% compared with the week before.");
  return [...new Set(out)].slice(0, 4);
}

/**
 * Two separate confidence readings, never one blanket word.
 * Price quote: how the price of the round trip was found (live quote vs pool-size estimate).
 * Safety checks: whether freeze authority, mint authority and holders all came back (see safetyOf in egress.js).
 * @param {{roundTrip: {basis: string}|null, priceSource?: string|null, safety?: {status: string, missing?: string[]}|null}} p
 * @returns {{price: "high"|"medium"|"low"|"none", safety: "complete"|"incomplete"|"notChecked", safetyMissing: string[]}}
 */
export function confidenceOf({ roundTrip, priceSource, safety }) {
  const price = !roundTrip ? "none" : roundTrip.basis === "quote" ? (priceSource === "pool" ? "medium" : "high") : "low";
  return { price, safety: /** @type {any} */ (safety?.status || "notChecked"), safetyMissing: safety?.missing || [] };
}

/** Biggest buy you could still sell in one go with under a 2% price drop. @param {any} h */
export function safeBuy(h) {
  if (!h || h.verdict === "unknown" || h.verdict === "stuck" && h.flags.some((f) => f.level === "red")) return null;
  return h.est?.sellableAt2 ?? null;
}

/**
 * Combine the two sources for "biggest buy that's still easy to sell". Live sell quotes win when they decide it
 * (ladderSafeBuy); the pool-size estimate stays as the fallback and is carried along so the page can show both.
 * @param {number|null} estimate safeBuy(h) @param {"quote"|"estimate"|undefined} estimateBasis h.sellableBasis
 * @param {ReturnType<typeof import("./ladder.js").ladderSafeBuy>} fromQuotes
 * @returns {{usd:number|null, basis:"quote"|"estimate", source:"ladder"|"model"|"none", below:number|null, atLeast:boolean, next:any, estimate:number|null, estimateBasis:"quote"|"estimate"}}
 */
export function safeBuyFrom(estimate, estimateBasis, fromQuotes) {
  const eb = estimateBasis === "quote" ? "quote" : "estimate";
  if (estimate == null) return { usd: null, basis: eb, source: "none", below: null, atLeast: false, next: null, estimate: null, estimateBasis: eb };
  if (fromQuotes) return { usd: fromQuotes.usd, basis: "quote", source: "ladder", below: fromQuotes.below, atLeast: fromQuotes.atLeast, next: fromQuotes.next, estimate, estimateBasis: eb };
  return { usd: estimate, basis: eb, source: "model", below: null, atLeast: false, next: null, estimate, estimateBasis: eb };
}

const money = (n) => (n >= 1e7 ? "more than $10M" : usd(n));
/**
 * One wording for the biggest easy buy, used by the page, the Blink and the share card.
 * @param {{safeBuyDetail?: ReturnType<typeof safeBuyFrom>, safeBuy?: number|null, safeBuyBasis?: string}} r
 * @returns {{value:string, basis:"quote"|"estimate"|null, sub:string, estimate:string|null}}
 */
export function safeBuyText(r) {
  const d = r.safeBuyDetail || (r.safeBuy == null ? null : { usd: r.safeBuy, basis: r.safeBuyBasis === "quote" ? "quote" : "estimate", source: "model", below: null, atLeast: false, next: null, estimate: r.safeBuy, estimateBasis: r.safeBuyBasis });
  if (!d || d.source === "none") return { value: "None: don't count on selling", basis: null, sub: "", estimate: null };
  const est = d.estimate != null ? "Pool-size estimate: about " + money(d.estimate) + "." : null;
  if (d.source === "ladder") {
    const nx = d.next ? (d.next.noRoute ? " Jupiter found no route for " + usd(d.next.usd) + "." : " The next size tested, " + usd(d.next.usd) + ", costs " + pct(d.next.loss) + ".") : "";
    if (d.usd == null) return { value: "Under " + usd(d.below), basis: "quote", sub: "Live sell quotes: even selling " + usd(d.below) + (d.next && !d.next.noRoute && d.next.usd === d.below ? " costs " + pct(d.next.loss) + "." : d.next?.noRoute ? " found no route." : " costs 2% or more."), estimate: est };
    if (d.atLeast) return { value: "At least " + money(d.usd), basis: "quote", sub: "Live sell quotes: every size tested up to " + usd(d.usd) + " sells for under a 2% loss.", estimate: est };
    return { value: "Up to " + money(d.usd), basis: "quote", sub: "Live sell quotes: " + usd(d.usd) + " sells for under a 2% loss." + nx, estimate: est };
  }
  return { value: d.usd >= 1e7 ? "More than $10M" : "about " + usd(d.usd), basis: d.basis, sub: d.basis === "quote" ? "A live quote shows selling all of it back costs under 2%." : "Worked out from pool size, not from a live quote. You could sell all of it later with under a 2% price drop.", estimate: null };
}

/** Parse the amount box / ?amount=. @param {unknown} v @returns {number|null} */
export function parseAmount(v) {
  const n = Number(String(v ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n) || n < PREBUY.minUsd || n > PREBUY.maxUsd) return null;
  return Math.round(n * 100) / 100;
}

/** Token box / URL segment: a mint, a symbol or a name. @param {unknown} v @returns {string|null} */
export function cleanQuery(v) {
  const s = String(v ?? "").trim().replace(/^\$/, "").slice(0, 64);
  if (!s || !/^[\p{L}\p{N} ._\-()]+$/u.test(s)) return null;
  return s;
}

/**
 * Pick the token a name or symbol means from CoinGecko onchain pool search results.
 * Exact symbol matches win over name matches; then tokens CoinGecko lists (a coin id); then the most 24 h trading.
 * Reported pool reserve comes last: spoof pools report huge reserves but almost no trading.
 * @param {any} body /onchain/search/pools response with include=base_token,quote_token @param {string} q
 */
export function rankSearch(body, q) {
  const want = String(q || "").trim().toLowerCase();
  const meta = new Map();
  for (const t of body?.included || []) meta.set(t.id, t.attributes || {});
  /** @type {Map<string, {mint:string,symbol:string,name:string,liquidity:number,exact:boolean}>} */
  const tokens = new Map();
  for (const p of body?.data || []) {
    const reserve = num(p.attributes?.reserve_in_usd);
    for (const side of ["base_token", "quote_token"]) {
      const id = p.relationships?.[side]?.data?.id || "";
      const a = meta.get(id) || {};
      const mint = a.address || id.replace(/^solana_/, "");
      const sym = String(a.symbol || "").toLowerCase(), name = String(a.name || "").toLowerCase();
      if (!mint || !(sym === want || name === want || name.includes(want) || sym.includes(want))) continue;
      const cur = tokens.get(mint) || { mint, symbol: a.symbol || "?", name: a.name || "", liquidity: 0, volume: 0, listed: Boolean(a.coingecko_coin_id), exact: sym === want || name === want };
      cur.liquidity += reserve;
      cur.volume += num(p.attributes?.volume_usd?.h24);
      tokens.set(mint, cur);
    }
  }
  return [...tokens.values()].sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.listed) - Number(a.listed) || b.volume - a.volume || b.liquidity - a.liquidity);
}
