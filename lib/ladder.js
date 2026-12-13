/**
 * Sell simulator ("exit ladder"): what selling $100 ... $10,000 (and a custom amount) of a token would return right now.
 * Pure functions, no I/O. Each size is priced by a live Jupiter sell quote when one came back, else by the same
 * constant-product estimate the exit engine uses, and every size carries its own label.
 */
import { estimateExit, THRESHOLDS } from "./egress.js";

export const RUNGS = Object.freeze([100, 500, 1000, 5000, 10000]);
/** Jupiter caps price impact at 100%. At or above this we treat the reported figure as a cap, not a measurement. */
export const IMPACT_CAP = 0.99;
/** A quote paying this much more than CoinGecko's price means the reference prices disagree; recovery is capped at 100%. */
export const ABOVE_PRICE = 1.02;
export const SCENARIOS = Object.freeze([{ key: "l25", cut: 0.25, label: "If the money in its pools fell 25%" }, { key: "l50", cut: 0.5, label: "If the money in its pools fell 50%" }]);

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };

/**
 * One size. Its measure is the execution shortfall when Jupiter quoted it (CoinGecko price x amount minus the quote's
 * proceeds), else the estimated pool impact. Jupiter price impact is carried as reported, for display only. basis: "quote" (Jupiter answered), "noroute" (Jupiter found no way to sell this much), "estimate"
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
    return { usd, basis: "quote", measure: "executionShortfall", receive, efficiency: receive / usd, executionShortfall: { usd: usd - raw, pct: (usd - raw) / usd }, jupiterPriceImpact: reported, estimatedPoolImpact: model ? model.loss : null, raw, at: quote.at || null, route: quote.route || null, notes, model };
  }
  const why = quote && !quote.ok ? quote.reason : "not_asked";
  if (why === "no_route") return { usd, basis: "noroute", measure: null, receive: 0, efficiency: 0, executionShortfall: null, jupiterPriceImpact: null, estimatedPoolImpact: model ? model.loss : null, why, at: quote.at || null, notes: [], model };
  if (model) return { usd, basis: "estimate", measure: "estimatedPoolImpact", receive: model.receive, efficiency: 1 - model.loss, executionShortfall: null, jupiterPriceImpact: null, estimatedPoolImpact: model.loss, why, notes: [], model };
  return { usd, basis: "none", measure: null, receive: null, efficiency: null, executionShortfall: null, jupiterPriceImpact: null, estimatedPoolImpact: null, why, notes: [], model: null };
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

/**
 * The full simulator answer from a token row and the quotes that came back (pure; shared by /api/ladder and the
 * pre-buy check so the page, the simulator and the share text use the same rows).
 * @param {{mint:string, row:any, source:string, fetchedAt:string, custom:number|null, list:number[], quotes:Record<number,any>, limited:boolean}} p
 */
export function buildLadder({ mint, row, source, fetchedAt, custom, list, quotes, limited }) {
  const price = Number(row.price_usd);
  const reserveKnown = row.total_reserve_in_usd != null && Number.isFinite(Number(row.total_reserve_in_usd));
  const reserve = Number(row.total_reserve_in_usd) || 0;
  const rows = price > 0 ? list.map((u) => rungRow(u, quotes[u] || null, reserve, reserveKnown)) : list.map((u) => rungRow(u, null, 0, false));
  return {
    source, fetchedAt, mint, symbol: row.symbol || "?", name: row.name || "",
    price: price > 0 ? price : null, priceSource: row.price_source || null, pricePool: row.price_pool || null, reserve: reserveKnown ? reserve : null,
    custom: custom || null, rows, scenarios: price > 0 ? scenarioRows(list, reserveKnown ? reserve : 0) : [], summary: ladderSummary(rows), rateLimited: limited,
  };
}

/**
 * Biggest easy buy from live sell quotes: the largest simulator size such that it and every smaller size lose less
 * than the "easy" threshold (THRESHOLDS.walkMaxSlip, 2%), measured on Jupiter quotes only. Same rule as the
 * simulator's "Up to $X sells for under a 2% loss", so the two can't disagree.
 * Returns null when the quotes can't decide it (no quote at the smallest size), so the caller falls back to the
 * pool-size estimate.
 * @param {ReturnType<typeof rungRow>[]} rows
 * @returns {null | {usd:number|null, basis:"quote", below:number|null, atLeast:boolean, next:{usd:number, loss:number|null, noRoute:boolean}|null}}
 */
export function ladderSafeBuy(rows) {
  const list = [...(rows || [])].sort((a, b) => a.usd - b.usd);
  if (!list.length) return null;
  const easyMin = 1 - THRESHOLDS.walkMaxSlip;
  let easy = null;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r.basis === "noroute") return { usd: easy, basis: "quote", below: easy == null ? r.usd : null, atLeast: false, next: { usd: r.usd, loss: null, noRoute: true } };
    if (r.basis !== "quote") {
      // A size without a live quote: the quotes can only vouch for what came before it.
      if (easy == null) return null;
      return { usd: easy, basis: "quote", below: null, atLeast: true, next: null };
    }
    if (r.efficiency >= easyMin) easy = r.usd;
    else return { usd: easy, basis: "quote", below: easy == null ? r.usd : null, atLeast: false, next: { usd: r.usd, loss: 1 - r.efficiency, noRoute: false } };
  }
  return { usd: easy, basis: "quote", below: null, atLeast: true, next: null };
}
