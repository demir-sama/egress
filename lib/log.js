/**
 * Structured server logs: one JSON object per line, readable in Vercel's runtime logs.
 * Never pass secrets here. Wallet addresses are shortened before logging.
 */
/** @param {string|undefined} a */
export const shortAddr = (a) => (a && a.length > 12 ? a.slice(0, 4) + "…" + a.slice(-4) : a || null);

/**
 * @param {"info"|"warn"|"error"} level
 * @param {string} event e.g. "wallet.ok", "cg.retry"
 * @param {Record<string, unknown>} [fields]
 */
export function log(level, event, fields = {}) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...fields });
  if (level === "error") console.error(line); else if (level === "warn") console.warn(line); else console.log(line);
}
