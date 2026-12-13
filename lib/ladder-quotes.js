/**
 * Read-only Jupiter sell quotes at each simulator size, shared by the sell simulator and the pre-buy check so both
 * show the same quotes. Respectful of Jupiter's keyless limit: two quotes at a time, a 60 s cache per token and size,
 * and once Jupiter says "slow down" the remaining sizes are not asked (they fall back to labelled estimates).
 */
import { quoteToUsdc, toRaw } from "./jupiter.js";

const TTL = 60_000, PAR = 2;
const cache = new Map();

/** @param {string} mint @param {number} usd @param {number} price @param {number} decimals */
async function quoteAt(mint, usd, price, decimals) {
  const key = mint + ":" + usd;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const v = await quoteToUsdc(mint, toRaw(usd / price, decimals));
  if (v.ok || v.reason === "no_route") { if (cache.size > 600) cache.delete(cache.keys().next().value); cache.set(key, { at: Date.now(), v }); }
  return v;
}

/**
 * @param {string} mint @param {number[]} list sizes in USD @param {number} price @param {number} decimals
 * @returns {Promise<{quotes: Record<number, any>, limited: boolean}>}
 */
export async function quoteRungs(mint, list, price, decimals) {
  /** @type {Record<number, any>} */
  const quotes = {};
  let limited = false;
  for (let i = 0; i < list.length; i += PAR) {
    const batch = list.slice(i, i + PAR);
    if (limited) { for (const u of batch) quotes[u] = { ok: false, reason: "skipped" }; continue; }
    const got = await Promise.all(batch.map((u) => quoteAt(mint, u, price, decimals)));
    batch.forEach((u, k) => { quotes[u] = got[k]; if (!got[k].ok && got[k].reason === "rate_limited") limited = true; });
  }
  return { quotes, limited };
}
