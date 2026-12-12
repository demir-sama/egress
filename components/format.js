/** Display formatting helpers shared by components. */
export const usd = (n) => n == null || !Number.isFinite(n) ? "n/a" : n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? "$" + Math.round(n).toLocaleString("en-US") : "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const pct = (x) => (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";
export const LABEL = { walk: "Walk out", squeeze: "Squeeze through", stuck: "Stuck" };
export const short = (a) => (a ? a.slice(0, 4) + "…" + a.slice(-4) : "");
