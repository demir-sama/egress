/**
 * Holder split read from Solana when CoinGecko's holder distribution is missing.
 * Source: getTokenLargestAccounts (the 20 largest token accounts) and getTokenSupply. Pure maths here, I/O in solana-rpc.js.
 * Token accounts, not owners: pools and exchanges count as holders, as they do in most holder tables.
 * Accounts 21-40 aren't returned by the RPC, so they are folded into "Everyone else" (never guessed).
 */

/** @param {string|number|bigint} v */
const big = (v) => { try { return BigInt(String(v).split(".")[0]); } catch { return null; } };

/**
 * @param {{amount: string}[]} largest raw amounts, largest first (as the RPC returns them)
 * @param {string} supplyRaw total supply, raw units
 * @returns {{top_10: number, "11_20": number, "21_40": number, rest: number, accounts: number}|null}
 */
export function holderSplitFromChain(largest, supplyRaw) {
  const supply = big(supplyRaw);
  if (!Array.isArray(largest) || !largest.length || supply == null || supply <= 0n) return null;
  const amounts = largest.map((a) => big(a?.amount)).filter((x) => x != null).sort((a, b) => (b > a ? 1 : b < a ? -1 : 0));
  if (!amounts.length) return null;
  const sum = (xs) => xs.reduce((s, x) => s + x, 0n);
  const pctOf = (x) => Number((x * 1_000_000n) / supply) / 10_000; // percent, 4 decimals, no float overflow
  const top10 = pctOf(sum(amounts.slice(0, 10)));
  const next10 = pctOf(sum(amounts.slice(10, 20)));
  if (top10 > 100.0001 || top10 + next10 > 100.0001) return null; // inconsistent read: treat as missing
  return { top_10: top10, "11_20": next10, "21_40": 0, rest: Math.max(0, 100 - top10 - next10), accounts: amounts.length };
}

/**
 * Fill CoinGecko's missing holder distribution with the on-chain split, labelled source "solana".
 * Never overwrites a CoinGecko value; a failed read leaves it missing (Safety checks stay Incomplete).
 * @param {any} info CoinGecko /info response or null @param {ReturnType<typeof holderSplitFromChain>} split @param {string} at ISO time of the read
 */
export function mergeHolders(info, split, at) {
  const a = info?.data?.attributes;
  if (!a || !split || a.holders?.distribution_percentage?.top_10 != null) return info;
  const { accounts, ...dist } = split;
  return { ...info, data: { ...info.data, attributes: { ...a, holders: { ...(a.holders || {}), distribution_percentage: dist, last_updated: at, source: "solana", accounts } } } };
}

/** Mints whose CoinGecko info came back without a holder split. @param {Record<string, any>} infos */
export function needsHolderRead(infos) {
  return Object.entries(infos).filter(([, i]) => i?.data?.attributes && i.data.attributes.holders?.distribution_percentage?.top_10 == null).map(([m]) => m);
}
