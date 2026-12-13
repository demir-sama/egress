/**
 * The reveal: the one holding with the biggest real gap between what it looks worth and what
 * you would get if you sold it today.
 *
 * Pure functions, no network, no clock. Nothing is invented: "looks like" is the holding's value
 * from CoinGecko and "you'd get" is sellTodayValue(), the same number that feeds the wallet total.
 */
import { sellTodayValue, THRESHOLDS } from "./egress.js";

/**
 * A gap is real when selling costs at least $1 (the app's minimum holding) and at least 2% of the
 * value (the app's own "open door" line). Smaller costs are rounding, not a trap.
 */
export const REVEAL = Object.freeze({ minGapUsd: THRESHOLDS.minHoldingUsd, minGapShare: THRESHOLDS.walkMaxSlip });

/**
 * Paper value vs sell-today value for one holding. Unknown doors have no measured gap, so null.
 * @param {{value:number, verdict:string}} h
 * @returns {{value:number, get:number, gap:number, share:number}|null}
 */
export function holdingGap(h) {
  if (!h || h.verdict === "unknown" || !(h.value > 0)) return null;
  const get = Math.min(h.value, Math.max(0, sellTodayValue(h)));
  const gap = h.value - get;
  return { value: h.value, get, gap, share: gap / h.value };
}

/**
 * The holding with the largest dollar gap among those with a real gap. Ties keep the larger holding
 * (holdings arrive sorted by value). Returns null when no holding has a real gap.
 * @param {any[]} holdings
 */
export function pickReveal(holdings) {
  let best = null;
  for (const h of holdings || []) {
    const g = holdingGap(h);
    if (!g || g.gap < REVEAL.minGapUsd || g.share < REVEAL.minGapShare) continue;
    if (!best || g.gap > best.gap) best = { holding: h, ...g };
  }
  return best;
}

/**
 * Which label the number deserves.
 *  quote    a live Jupiter answer (a price, or "no route") fetched with this check
 *  estimate pool-size math, no live quote
 *  sample   the recorded snapshot, not today's data
 * @param {{source?:string, fetchedAt?:string, capturedAt?:string}} d @param {any} h
 * @returns {{kind:"quote"|"estimate"|"sample", at:string|null}}
 */
export function revealBasis(d, h) {
  if (d?.source !== "live") return { kind: "sample", at: d?.capturedAt || null };
  // With no holding picked, the wallet as a whole is "live quote" when it was checked with Jupiter quotes.
  const live = h ? h.est?.basis === "quote" || (h.quote && h.quote.ok === false && h.quote.reason === "no_route") : Number(d.quoted) > 0;
  return { kind: live ? "quote" : "estimate", at: d.fetchedAt || null };
}

/**
 * Everything the reveal card shows, taken from a /api/wallet response.
 * @param {any} d
 * @returns {{status:"gap", holding:any, value:number, get:number, gap:number, share:number, basis:ReturnType<typeof revealBasis>}
 *   | {status:"none", checked:number, unknown:number, basis:{kind:"quote"|"estimate"|"sample", at:string|null}}}
 */
export function buildReveal(d) {
  const holdings = d?.holdings || [];
  const pick = pickReveal(holdings);
  if (pick) return { status: "gap", ...pick, basis: revealBasis(d, pick.holding) };
  const unknown = holdings.filter((h) => h.verdict === "unknown").length;
  return { status: "none", checked: holdings.length - unknown, unknown, basis: revealBasis(d, null) };
}
