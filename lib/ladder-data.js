/**
 * Sell simulator data layer: resolves the token (same as the pre-buy check), prices it with tokenRow (same price in
 * every view), then asks Jupiter for read-only sell quotes at each size. Respectful of Jupiter's keyless limit:
 * two quotes at a time, a 60 s cache per token and size, and once Jupiter says "slow down" the remaining sizes are not
 * asked and fall back to labelled estimates.
 */
import seed from "../data/seed.json";
import { tokenRow } from "./coingecko.js";
import { resolveToken, DEMO_TOKEN } from "./prebuy-data.js";
import { quoteToUsdc, toRaw } from "./jupiter.js";
import { rungRow, sizes, scenarioRows, ladderSummary } from "./ladder.js";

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

/** @param {string} q token query @param {number|null} custom */
export async function ladderCheck(q, custom) {
  const { mint } = await resolveToken(q);
  let row, source = "live";
  try { ({ row } = await tokenRow(mint)); }
  catch (e) {
    const s = mint === DEMO_TOKEN ? seed.balances.data.attributes.balances.find((b) => b.address === DEMO_TOKEN) : null;
    if (!s) throw e;
    row = { ...s, price_source: "token" }; source = "snapshot";
  }
  const price = Number(row.price_usd), decimals = row.decimals;
  const reserveKnown = row.total_reserve_in_usd != null && Number.isFinite(Number(row.total_reserve_in_usd));
  const reserve = Number(row.total_reserve_in_usd) || 0;
  const list = sizes(custom);
  const quotes = {};
  let limited = false;
  if (source === "live" && price > 0 && decimals != null) {
    for (let i = 0; i < list.length; i += PAR) {
      const batch = list.slice(i, i + PAR);
      if (limited) { for (const u of batch) quotes[u] = { ok: false, reason: "skipped" }; continue; }
      const got = await Promise.all(batch.map((u) => quoteAt(mint, u, price, decimals)));
      batch.forEach((u, k) => { quotes[u] = got[k]; if (!got[k].ok && got[k].reason === "rate_limited") limited = true; });
    }
  }
  const rows = price > 0 ? list.map((u) => rungRow(u, quotes[u] || null, reserve, reserveKnown)) : list.map((u) => rungRow(u, null, 0, false));
  return {
    source, fetchedAt: source === "live" ? new Date().toISOString() : seed.capturedAt, mint, symbol: row.symbol || "?", name: row.name || "",
    price: price > 0 ? price : null, priceSource: row.price_source || null, pricePool: row.price_pool || null, reserve: reserveKnown ? reserve : null,
    custom: custom || null, rows, scenarios: price > 0 ? scenarioRows(list, reserveKnown ? reserve : 0) : [], summary: ladderSummary(rows), rateLimited: limited,
  };
}
