/**
 * Wording that must stay the same everywhere it appears (UI, evidence list, Methodology, README, tests).
 * Pure strings and tiny formatters; no I/O.
 */
export const LABELS = Object.freeze({
  // Two different liquidity figures. The token total is CoinGecko's token-level total_reserve_in_usd and feeds every estimate.
  // The pool total is one pool's own reserve_in_usd from the pool table. They are separate measurements and do not add up to each other.
  tokenLiquidity: "Token liquidity, all pools (CoinGecko total)",
  tokenLiquidityNote: "CoinGecko's total for this token: the value of this token's own side of its pools. The estimates use it as it is. It isn't the sum of the pool table below, which lists each pool's own total.",
  poolTotal: "This pool's total",
  poolTableNote: "Each figure is that pool's own total liquidity, both sides, as CoinGecko reports it. CoinGecko's token total above counts only this token's side, so the two won't match.",
  // The easy-to-sell amount comes from the pool-size model unless a live quote already shows the whole position sells under 2%.
  estimateFromPool: "Estimate from pool size",
  quoteBacked: "Backed by a live quote",
  // Attribution (CoinGecko brand guidelines: https://brand.coingecko.com/resources/attribution-guide)
  dataCredit: "Data by CoinGecko API",
  geckoTerminalCredit: "On-chain data provided by GeckoTerminal",
  builtBy: "Built by Demir",
});

/** @param {"estimate"|"quote"|undefined} basis */
export const sellBasisLabel = (basis) => (basis === "quote" ? LABELS.quoteBacked : LABELS.estimateFromPool);

const LEVEL = { high: "High", medium: "Medium", low: "Low", none: "None" };
/** "Price quote: High". @param {{price?: string}|null|undefined} c */
export const priceQuoteLabel = (c) => (c?.price ? "Price quote: " + (LEVEL[c.price] || c.price) : "");
const SAFETY = { complete: "Complete", incomplete: "Incomplete", notChecked: "Not checked" };
/** "Safety checks: Incomplete". @param {{safety?: string}|null|undefined} c */
export const safetyLabel = (c) => (c?.safety ? "Safety checks: " + (SAFETY[c.safety] || c.safety) : "");
