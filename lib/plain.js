/**
 * Beginner wording for a door: one plain reason and one next step.
 * Derived only from fields the engine already computed (verdict, flags, est, quote). No new numbers.
 */
import { usd } from "../components/format.js";
import { sellTodayValue } from "./egress.js";
import { sellBasisLabel } from "./labels.js";

const pct = (x) => (!Number.isFinite(x) ? "?" : x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";

/** Plain sentence per flag code. Falls back to the engine's own text. */
const RED = {
  impostor: (h) => "It uses the name " + String(h.symbol || "").toUpperCase() + " but is not the real " + String(h.symbol || "").toUpperCase() + ", so it is worth little or nothing.",
  noroute: () => "Jupiter, the swap service most Solana wallets use, found no way to sell it right now.",
  honeypot: () => "It is flagged as a trap: buying works, but selling may not.",
  freeze: () => "Its creator can freeze your tokens, so you may not be able to sell.",
  thin: () => "Almost no money sits in its trading pools (under $1,000), so there is very little room to sell. That makes it hard to sell, not necessarily a scam.",
};
const AMBER = {
  freeze: "Its creator can freeze tokens. That is a risk even though you can sell it today.",
  mint: "Its creator can still create more of it, which can push the price down.",
  concentration: "A few wallets hold most of it. If they sell, the price can drop fast.",
  young: "Its trading pool is under 7 days old, so there is little history to trust.",
  "crowd-empty": "Hardly anyone trades it, so there may be few buyers when you sell.",
  "crowd-party": "Only a small group of wallets trades it, so there may be few buyers when you sell.",
  refprice: "CoinGecko's prices for it disagree, so its dollar value and what you'd get back are uncertain.",
};

/**
 * One plain reason, in the same order the verdict was decided.
 * @param {any} h a holding from analyzeHolding
 */
export function plainReason(h) {
  if (h.verdict === "unknown") return "Egress could not find enough price data to tell if you could sell it.";
  const red = h.flags.find((f) => f.level === "red");
  if (red) return (RED[red.code] ? RED[red.code](h) : red.text.replace(/\.?$/, ".")) ;
  const live = h.est.basis === "quote";
  if (h.refPrice?.uncertain) return AMBER.refprice + (live ? " A live quote for all of it pays about " + usd(Math.round(h.est.receive * 100) / 100) + "." : "");
  const cost = pct(h.est.slip);
  if (h.est.slip > 0.10) return live ? "Jupiter's live quote for all of it pays about " + cost + " less than CoinGecko's price (less than screen price)." : "Selling all of it would cost about " + cost + " of its value (estimated pool impact), because there is not much money in its pools.";
  if (h.est.slip > 0.02) return live ? "Jupiter's live quote for all of it pays about " + cost + " less than CoinGecko's price (less than screen price). Selling in smaller pieces costs less." : "Selling all of it at once would cost about " + cost + " of its value (estimated pool impact). Selling in smaller pieces costs less.";
  const amber = h.flags.find((f) => f.level === "amber");
  if (amber) return AMBER[amber.code] || amber.text.replace(/\.?$/, ".");
  return live ? "You could sell all of it for about " + cost + " less than CoinGecko's price (less than screen price)." : "You could sell all of it and lose about " + cost + " of its value (estimated pool impact).";
}

/**
 * One next step.
 * @param {any} h a holding from analyzeHolding
 */
export function nextStep(h) {
  if (h.verdict === "unknown") return "Check its pools yourself before you count on this.";
  // The $0 advice only when the sell-today number really is $0 (same rule as the wallet total).
  const basis = " (" + sellBasisLabel(h.sellableBasis).toLowerCase() + ")";
  // Live quotes at the simulator sizes win over the pool-size estimate (same 2% rule as the sell simulator).
  const ss = h.safeSell;
  if (ss && ss.basis === "quote" && (h.verdict === "squeeze" || (h.verdict === "stuck" && sellTodayValue(h) > 0))) {
    const q = " (" + sellBasisLabel("quote").toLowerCase() + ")";
    if (ss.usd == null) return "Even selling " + usd(ss.below) + " at a time costs 2% or more" + q + ". Sell only what you must, in small pieces.";
    return (h.verdict === "stuck" ? "Sell at most " : "Sell up to ") + usd(ss.usd) + " at a time" + q + " to keep the loss under 2%" + (h.verdict === "stuck" ? "." : ", then wait and sell the rest.");
  }
  if (h.verdict === "stuck") return sellTodayValue(h) > 0 ? "Sell at most " + usd(h.est.sellableAt2) + " at a time" + basis + " to keep the price drop under 2%." : "Don't count on selling this. Treat it as worth $0.";
  if (h.est.sellableAt2 >= h.value) return h.verdict === "squeeze" ? "You can sell all of it now, but read the warning first." : "You can sell all of it in one go.";
  return "Sell up to " + usd(h.est.sellableAt2) + " at a time" + basis + " to keep the price drop under 2%, then wait and sell the rest.";
}
