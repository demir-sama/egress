/** Display formatting helpers shared by components. */
export const usd = (n) => n == null || !Number.isFinite(n) ? "Unknown" : n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? "$" + Math.round(n).toLocaleString("en-US") : "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const pct = (x) => x == null || !Number.isFinite(x) ? "Unknown" : (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";
/** One door vocabulary: Open = walk out, Narrow = squeeze through, Jammed = stuck. */
export const LABEL = { walk: "Open · walk out", squeeze: "Narrow · squeeze through", stuck: "Jammed · stuck", unknown: "Unknown" };
export const DOORWORD = { walk: "open", squeeze: "narrow", stuck: "jammed", unknown: "unknown" };
export const short = (a) => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");

/** One short line each, shown wherever the term appears. */
export const PLAIN = {
  impact: "Price impact: how much the price drops because of your own sale. Big sale, small pool, big drop.",
  impostor: "Impostor ticker: a token using a famous name like USDT that isn't the real one, so it's worth little or nothing.",
  freeze: "Freeze authority: the issuer can lock your tokens so you can't move or sell them.",
  mint: "Mint authority: the issuer can create more tokens at any time, which can push the price down.",
  crowd: "Crowd check: how many different wallets traded the main pool in the last 24 hours. Fewer wallets means fewer buyers when you sell.",
};
export const FLAG_PLAIN = { impostor: PLAIN.impostor, freeze: PLAIN.freeze, mint: PLAIN.mint, "crowd-empty": PLAIN.crowd, "crowd-party": PLAIN.crowd };
