/**
 * Safer sell size for wallet holdings, from live Jupiter quotes at the simulator sizes (the same rule as the pre-buy
 * check's biggest easy buy: the largest size where it and every smaller size lose under 2%). Only for holdings that
 * can't sell all at once under 2% and already have a live quote; the pool-size estimate stays as the fallback.
 */
import { RUNGS, rungRow, ladderSafeBuy } from "./ladder.js";
import { quoteRungs } from "./ladder-quotes.js";

/** Which holdings get the extra quotes: narrow or jammed, a live quote exists, worth over $100, the estimate says not all of it. @param {any[]} holdings @param {number} limit */
export function safeSellCandidates(holdings, limit = 2) {
  return (holdings || [])
    .filter((h) => (h.verdict === "squeeze" || h.verdict === "stuck") && h.quote?.ok && !h.quote.self && h.priceUsd > 0 && h.decimals != null && h.value > RUNGS[0] && h.est && h.est.sellableAt2 < h.value)
    .sort((a, b) => b.value - a.value).slice(0, limit);
}

/** Sizes to quote for a holding: the simulator sizes below its value. @param {number} value */
export const safeSellSizes = (value) => RUNGS.filter((u) => u < value);

/**
 * The safe-sell reading from quoted rows (pure). null = the quotes can't decide it (keep the pool-size estimate).
 * @param {any[]} rows rungRow results @param {number} estimate h.est.sellableAt2
 */
export function safeSellFromRows(rows, estimate) {
  const s = ladderSafeBuy(rows);
  return s ? { ...s, estimate } : null;
}

/**
 * Attach h.safeSell to up to `limit` holdings. Never blocks the wallet for long: after waitMs the rest keep the estimate.
 * @param {any} w wallet result with holdings @param {{limit?: number, waitMs?: number}} [o]
 */
export async function withQuotedSafeSell(w, o = {}) {
  const { limit = 2, waitMs = 5000 } = o;
  const picks = safeSellCandidates(w?.holdings, limit);
  if (!picks.length) return w;
  const run = Promise.all(picks.map(async (h) => {
    const list = safeSellSizes(h.value);
    const { quotes } = await quoteRungs(h.address, list, h.priceUsd, h.decimals);
    const rows = list.map((u) => rungRow(u, quotes[u] || null, h.reserve, h.reserveKnown));
    return [h.address, safeSellFromRows(rows, h.est.sellableAt2)];
  }));
  const got = await Promise.race([run, new Promise((r) => setTimeout(() => r([]), waitMs))]).catch(() => []);
  const map = new Map(/** @type {any[]} */ (got));
  return { ...w, holdings: w.holdings.map((h) => (map.get(h.address) ? { ...h, safeSell: map.get(h.address) } : h)) };
}
