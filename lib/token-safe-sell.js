/**
 * One safe sell amount for a token check (/check/<token>), shared by the top summary
 * ("Biggest buy that's still easy to sell"), the token card's "Next step" and the "Why?" panel, so the three can't disagree.
 * Live Jupiter quotes first: the sell simulator's ladder rule (the largest size where it and every smaller size lose under 2%,
 * THRESHOLDS.walkMaxSlip), labelled "Backed by a live quote". When the ladder can't decide but a live quote shows the whole
 * position sells under 2% (h.sellableBasis "quote"), that quote backs "all of it". The pool-size estimate is used only when no
 * live quote decides it, labelled "Estimate from pool size (no live quote)". The pool estimate is kept beside a live figure as
 * extra evidence only. Pure, no I/O. Wallet cards don't use this (they keep their own h.safeSell).
 */
import { usd } from "../components/format.js";
import { sellTodayValue } from "./egress.js";
import { sellBasisLabel } from "./labels.js";
import { safeBuyFrom, safeBuy, safeBuyText } from "./prebuy.js";
import { ladderSafeBuy } from "./ladder.js";

export const NO_QUOTE_LABEL = "Estimate from pool size (no live quote)";
const money = (n) => (n >= 1e7 ? "more than $10M" : usd(n));

/**
 * @param {any} r a token-check answer ({holding, ladder, safeBuyDetail})
 * @returns {null | {basis:"quote"|"estimate"|"none", source:"ladder"|"whole"|"estimate"|"none", usd:number|null, below:number|null,
 *   atLeast:boolean, next:any, allOfIt:boolean, estimate:number|null, value:number, detail:any}}
 */
export function tokenSafeSell(r) {
  const h = r?.holding;
  if (!h) return null;
  const d = r.safeBuyDetail || safeBuyFrom(safeBuy(h), h.sellableBasis, r.ladder?.rows ? ladderSafeBuy(r.ladder.rows) : null);
  const value = Number(h.value) || 0;
  const estimate = d.estimate ?? (h.est?.sellableAt2 ?? null);
  const base = { below: null, atLeast: false, next: null, allOfIt: false, estimate, value, detail: d };
  if (d.source === "none" || h.verdict === "unknown") return { ...base, basis: "none", source: "none", usd: null };
  if (d.source === "ladder") {
    const allOfIt = d.usd != null && d.usd >= value;
    return { ...base, basis: "quote", source: "ladder", usd: d.usd, below: d.below, atLeast: d.atLeast, next: d.next, allOfIt };
  }
  // No ladder decision. A live quote for the whole position under 2% still backs "all of it".
  if (h.sellableBasis === "quote" || d.basis === "quote") return { ...base, basis: "quote", source: "whole", usd: value, atLeast: false, allOfIt: true };
  return { ...base, basis: "estimate", source: "estimate", usd: estimate, allOfIt: estimate != null && estimate >= value };
}

/** The label shown beside the amount. @param {ReturnType<typeof tokenSafeSell>} s */
export function tokenSafeSellLabel(s) {
  if (!s || s.basis === "none") return "";
  return s.basis === "quote" ? sellBasisLabel("quote") : NO_QUOTE_LABEL;
}

/** Short amount text, the same in all three places: "Up to $1,000", "At least $10,000", "Under $100", "about $1,908". */
export function tokenSafeSellAmount(s) {
  if (!s || s.basis === "none") return "None: don't count on selling";
  if (s.source === "ladder") {
    if (s.usd == null) return "Under " + usd(s.below);
    return (s.atLeast ? "At least " : "Up to ") + money(s.usd);
  }
  if (s.source === "whole") return "All of it";
  return s.usd >= 1e7 ? "More than $10M" : "about " + usd(s.usd);
}

/** Top summary ("Biggest buy that's still easy to sell"). Ladder and none keep the existing wording from safeBuyText. */
export function tokenSafeSellSummary(r) {
  const s = tokenSafeSell(r);
  if (!s) return { ...safeBuyText(r), label: "" };
  if (s.source === "ladder" || s.basis === "none") { const t = safeBuyText({ safeBuyDetail: s.detail }); return { ...t, label: tokenSafeSellLabel(s) }; }
  const est = s.estimate != null ? "Pool-size estimate: about " + money(s.estimate) + "." : null;
  if (s.source === "whole") return { value: "All of it", basis: "quote", label: tokenSafeSellLabel(s), sub: "A live quote shows selling all of it back costs under 2%.", estimate: est };
  return { value: tokenSafeSellAmount(s), basis: "estimate", label: NO_QUOTE_LABEL, sub: "Worked out from pool size, not from a live quote. You could sell all of it later with under a 2% price drop.", estimate: null };
}

/** The token card's "Next step" sentence. @param {any} h the holding @param {ReturnType<typeof tokenSafeSell>} s */
export function tokenNextStep(h, s) {
  if (!s || s.basis === "none" || h.verdict === "unknown") return "Check its pools yourself before you count on this.";
  const tag = " (" + tokenSafeSellLabel(s).toLowerCase() + ")";
  const canSell = sellTodayValue(h) > 0;
  if (h.verdict === "stuck" && !canSell) return "Don't count on selling this. Treat it as worth $0.";
  if (s.source === "ladder" && s.usd == null) return "Even selling " + usd(s.below) + " at a time costs 2% or more" + tag + ". Sell only what you must, in small pieces.";
  if (s.allOfIt) return (s.source === "ladder" ? "You can sell all of it in one go" + tag + ": " + tokenSafeSellAmount(s).replace(/^U/, "u").replace(/^A/, "a") + " sells for under a 2% loss." : "You can sell all of it in one go" + tag + ".");
  const amt = s.source === "ladder" ? usd(s.usd) : usd(s.usd);
  const lead = h.verdict === "stuck" ? "Sell at most " : "Sell up to ";
  const goal = s.basis === "quote" ? " to keep the loss under 2%" : " to keep the price drop under 2%";
  return lead + amt + (s.source === "ladder" && s.atLeast ? " at a time" : " at a time") + tag + goal + (h.verdict === "stuck" ? "." : ", then wait and sell the rest.");
}

/** The "Why?" panel row: heading, amount, label, and the pool estimate as extra evidence when a live figure is shown. */
export function tokenSafeSellWhy(s) {
  if (!s) return null;
  if (s.basis === "none") return { heading: "Most you can sell at once with under a 2% loss", amount: "Unknown", label: "", evidence: null };
  const heading = s.basis === "quote" ? "Most you can sell at once with under a 2% loss" : "Most you can sell at once with under 2% estimated pool impact";
  const evidence = s.basis === "quote" && s.estimate != null ? "Not the recommended amount. For comparison only, the pool-size estimate: about " + money(s.estimate) + "." : null;
  return { heading, amount: tokenSafeSellAmount(s), label: tokenSafeSellLabel(s), evidence };
}
