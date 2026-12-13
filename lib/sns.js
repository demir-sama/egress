/**
 * .sol names (Solana Name Service) -> wallet address, read-only, via the SNS SDK proxy.
 * The resolved address is always shown next to the name, so nothing is hidden.
 */
export const SOL_NAME = /^[a-z0-9-_]{1,63}\.sol$/i;

/** @param {unknown} s */
export function isSolName(s) { return typeof s === "string" && SOL_NAME.test(s.trim()); }

/** @param {string} name e.g. "bonfida.sol" @returns {Promise<string|null>} */
export async function resolveSolName(name) {
  const label = name.trim().toLowerCase().replace(/\.sol$/, "");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch("https://sdk-proxy.sns.id/resolve/" + encodeURIComponent(label), { signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j?.s === "ok" && typeof j.result === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(j.result) ? j.result : null;
  } catch { return null; } finally { clearTimeout(t); }
}
