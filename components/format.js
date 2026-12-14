/** Display formatting helpers shared by components. */
export const usd = (n) => n == null || !Number.isFinite(n) ? "Unknown" : n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? "$" + Math.round(n).toLocaleString("en-US") : n === 0 ? "$0" : "$" + n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
export const pct = (x) => x == null || !Number.isFinite(x) ? "Unknown" : (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";
/** One door vocabulary: Open, Narrow, Jammed, each with a plain-English verdict. */
export const LABEL = { walk: "Open · easy to sell", squeeze: "Narrow · sell in pieces", stuck: "Jammed · hard to sell", unknown: "Unknown · can't tell" };
export const DOORWORD = { walk: "open", squeeze: "narrow", stuck: "jammed", unknown: "unknown" };
export const short = (a) => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");

/** One short line each, shown wherever the term appears. */
export const PLAIN = {
  impact: "Less than screen price: how much less a live quote pays than CoinGecko's price × balance. Estimated pool impact: the same idea worked out from pool size when there is no quote. Big sale, small pool, big gap.",
  impostor: "Impostor ticker: a token using a famous name like USDT that isn't the real one, so it's worth little or nothing.",
  freeze: "Freeze authority: the issuer can lock your tokens so you can't move or sell them.",
  mint: "Mint authority: the issuer can create more tokens at any time, which can push the price down.",
  crowd: "Crowd check: how many different wallets traded the main pool in the last 24 hours. Fewer wallets means fewer buyers when you sell.",
};
export const FLAG_PLAIN = { impostor: PLAIN.impostor, freeze: PLAIN.freeze, mint: PLAIN.mint, "crowd-empty": PLAIN.crowd, "crowd-party": PLAIN.crowd };

/** "13 Dec, 02:23 GMT+1" in the reader's own time zone, or "" when there is no time. @param {string|null|undefined} iso */
export function whenLabel(iso) {
  const t = iso ? new Date(iso) : null;
  if (!t || Number.isNaN(t.getTime())) return "";
  return t.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" });
}

/** "just now", "2 min ago", "3 h ago" relative to now (ms). @param {string|null|undefined} iso @param {number} now */
export function agoLabel(iso, now) {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t) || !now) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago";
  return Math.round(s / 86400) + " d ago";
}
