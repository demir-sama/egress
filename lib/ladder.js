/**
 * Sell simulator ("exit ladder"): what selling $100 ... $10,000 (and a custom amount) of a token would return right now.
 * Pure functions, no I/O. Each size is priced by a live Jupiter sell quote when one came back, else by the same
 * constant-product estimate the exit engine uses, and every size carries its own label.
 */
import { estimateExit } from "./egress.js";

export const RUNGS = Object.freeze([100, 500, 1000, 5000, 10000]);
/** Jupiter caps price impact at 100%. At or above this we treat the reported figure as a cap, not a measurement. */
export const IMPACT_CAP = 0.99;
/** A quote paying this much more than CoinGecko's price means the reference prices disagree; recovery is capped at 100%. */
export const ABOVE_PRICE = 1.02;
export const SCENARIOS = Object.freeze([{ key: "l25", cut: 0.25, label: "If the money in its pools fell 25%" }, { key: "l50", cut: 0.5, label: "If the money in its pools fell 50%" }]);

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };

/**
 * One size. basis: "quote" (Jupiter answered), "noroute" (Jupiter found no way to sell this much), "estimate"
 * (no quote; pool-size maths), "none" (no quote and no liquidity figure).
 * @param {number} usd value sold at CoinGecko's price @param {any} quote result of quoteToUsdc, or null
 * @param {number} reserveUsd total pool liquidity @param {boolean} reserveKnown
 */
export function rungRow(usd, quote, reserveUsd, reserveKnown) {
  const m = reserveKnown ? estimateExit(usd, reserveUsd) : null;
  const model = m ? { receive: m.receive, loss: m.slip } : null;
  if (quote?.ok && Number.isFinite(num(quote.outUsd))) {
    const raw = Math.max(0, num(quote.outUsd));
    const receive = Math.min(usd, raw);
    const reported = quote.priceImpactPct == null ? null : num(quote.priceImpactPct);
    const notes = [];
    // Jupiter reports price impact capped at 100%. We always explain it, and say whether the quote still pays a real share.
    if (reported != null && reported >= IMPACT_CAP) notes.push(raw / usd >= 0.1 ? "impact100" : "impact100-real");
    if (raw > usd * ABOVE_PRICE) notes.push("above");
    return { usd, basis: "quote", receive, loss: 1 - receive / usd, efficiency: receive / usd, raw, at: quote.at || null, reportedImpact: reported, route: quote.route || null, notes, model };
  }
  const why = quote && !quote.ok ? quote.reason : "not_asked";
  if (why === "no_route") return { usd, basis: "noroute", receive: 0, loss: 1, efficiency: 0, why, at: quote.at || null, notes: [], model };
  if (model) return { usd, basis: "estimate", receive: model.receive, loss: model.loss, efficiency: 1 - model.loss, why, notes: [], model };
  return { usd, basis: "none", receive: null, loss: null, efficiency: null, why, notes: [], model: null };
}

/** Sizes to price: the fixed rungs plus a custom amount, sorted, without duplicates. @param {number|null} custom */
export function sizes(custom) {
  const s = new Set(RUNGS);
  if (custom && custom >= 1) s.add(Math.round(custom * 100) / 100);
  return [...s].sort((a, b) => a - b);
}

/** Hypothetical: the estimate if pool liquidity fell by each scenario's cut. Model only. @param {number[]} list @param {number} reserveUsd */
export function scenarioRows(list, reserveUsd) {
  if (!(reserveUsd > 0)) return [];
  return SCENARIOS.map((s) => ({ ...s, points: list.map((usd) => ({ usd, efficiency: 1 - estimateExit(usd, reserveUsd * (1 - s.cut)).slip })) }));
}

/**
 * Plain summary of the curve. @param {ReturnType<typeof rungRow>[]} rows
 * @returns {{line:string, easyUpTo:number|null}}
 */
export function ladderSummary(rows) {
  const priced = rows.filter((r) => r.efficiency != null);
  if (!priced.length) return { line: "Egress can't price a sale of this token at any size right now.", easyUpTo: null };
  if (priced.every((r) => r.basis === "noroute")) return { line: "Jupiter found no way to sell this token for USDC at any of these sizes right now.", easyUpTo: null };
  const easy = priced.filter((r) => r.efficiency >= 0.98).map((r) => r.usd);
  const first = priced[0], last = priced[priced.length - 1];
  const p = (x) => (x * 100 >= 99.95 ? "100" : (x * 100).toFixed(1)) + "%";
  const m = (n) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const line = first === last
    ? "Selling " + m(first.usd) + " returns about " + p(first.efficiency) + " of its value."
    : "Selling " + m(first.usd) + " returns about " + p(first.efficiency) + " of its value; selling " + m(last.usd) + " returns about " + p(last.efficiency) + ".";
  // easyUpTo: the largest size such that it and every smaller size lose under 2%.
  let easyUpTo = null;
  for (const r of priced) { if (r.efficiency >= 0.98) easyUpTo = r.usd; else break; }
  return { line, easyUpTo: easy.length ? easyUpTo : null };
}

/**
 * Hypothetical result for a price the user says they paid. Uses their number, not market data.
 * @param {number} entryPrice dollars per token @param {number} tokens @param {number|null} receive dollars a sale returns now
 */
export function entryResult(entryPrice, tokens, receive) {
  const e = num(entryPrice), t = num(tokens);
  if (!(e > 0) || !(t > 0) || receive == null) return null;
  const cost = e * t;
  return { cost, receive, pnl: receive - cost, pnlPct: (receive - cost) / cost };
}
