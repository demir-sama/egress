/**
 * Data layer: composes Coingecko calls into what the app needs, with recorded-snapshot
 * fallback for the demo wallet. No presentation logic here; analysis lives in egress.js.
 */
import seed from "../data/seed.json";
import { cgGet } from "./cg-client";
import { analyzeWallet, summarizeTrades } from "./egress";

export const DEMO_WALLET = seed.wallet;
/** Token info + pools are fetched for the largest N non-native holdings (credit budget). */
export const LOCK_CHECK_LIMIT = 12;

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/** @param {unknown} a */
export function isSolanaAddress(a) { return typeof a === "string" && SOLANA_ADDRESS.test(a); }

/** @param {string} address */
export async function liveWallet(address) {
  const balances = await cgGet("/onchain/wallets/" + address + "/balances?networks=solana&per_page=100&value_usd_min=1");
  const list = (balances?.data?.attributes?.balances || [])
    .filter((h) => h.token_type !== "native" && Number(h.value_usd) >= 1)
    .slice(0, LOCK_CHECK_LIMIT);
  const entries = await Promise.all(list.map(async (h) => {
    const [info, pools] = await Promise.all([
      cgGet("/onchain/networks/solana/tokens/" + h.address + "/info").catch(() => null),
      cgGet("/onchain/networks/solana/tokens/" + h.address + "/pools?page=1").catch(() => null),
    ]);
    return [h.address, { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null }];
  }));
  return analyzeWallet(balances, Object.fromEntries(entries));
}

export function seededWallet() {
  return { ...analyzeWallet(seed.balances, seed.tokens), capturedAt: seed.capturedAt };
}

/**
 * Live analysis, falling back to the recorded snapshot for the demo wallet only.
 * @param {string} address
 */
export async function walletWithFallback(address) {
  try {
    return { source: "live", fetchedAt: new Date().toISOString(), ...(await liveWallet(address)) };
  } catch (e) {
    if (address === DEMO_WALLET) return { source: "snapshot", note: "Live data was unavailable, so this is the recorded snapshot.", ...seededWallet() };
    throw e;
  }
}

/** @param {string} mint @param {number} positionUsd */
export async function tokenTrades(mint, positionUsd) {
  try {
    const body = await cgGet("/onchain/networks/solana/tokens/" + mint + "/trades");
    return { source: "live", ...summarizeTrades(body, positionUsd) };
  } catch (e) {
    const rec = seed.trades?.[mint];
    if (rec) return { source: "snapshot", capturedAt: seed.tradesCapturedAt, ...summarizeTrades(rec, positionUsd) };
    throw e;
  }
}
