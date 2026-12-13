/**
 * Sell simulator data layer: resolves the token (same as the pre-buy check), prices it with tokenRow (same price in
 * every view), then asks Jupiter for read-only sell quotes at each size (lib/ladder-quotes.js: two at a time, 60 s
 * cache, and once Jupiter says "slow down" the remaining sizes fall back to labelled estimates).
 */
import seed from "../data/seed.json";
import { tokenRow } from "./coingecko.js";
import { resolveToken, DEMO_TOKEN } from "./prebuy-data.js";
import { quoteRungs } from "./ladder-quotes.js";
import { sizes, buildLadder } from "./ladder.js";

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
  const list = sizes(custom);
  const { quotes, limited } = source === "live" && price > 0 && decimals != null ? await quoteRungs(mint, list, price, decimals) : { quotes: {}, limited: false };
  return buildLadder({ mint, row, source, fetchedAt: source === "live" ? new Date().toISOString() : seed.capturedAt, custom, list, quotes, limited });
}
