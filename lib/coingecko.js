/**
 * Data layer: composes Coingecko (and, in Demo mode, Solana RPC) calls into what the app
 * needs, with recorded-snapshot fallback for the demo wallet. No presentation logic here;
 * analysis lives in egress.js.
 */
import seed from "../data/seed.json";
import { cgGet, dataPath } from "./cg-client";
import { walletTokenAccounts, mintDecimals } from "./solana-rpc";
import { analyzeWallet, summarizeTrades } from "./egress";

export const DEMO_WALLET = seed.wallet;
/** Token info + pools are fetched for the largest N non-native holdings (credit budget). */
export const LOCK_CHECK_LIMIT = 12;
/** Demo plan: 100 calls/min, so fewer lock checks and a cap on priced mints. */
export const DEMO_LOCK_CHECK_LIMIT = 6;
export const DEMO_PRICE_LIMIT = 90;
const NATIVE = "11111111111111111111111111111111";
const WSOL = "So11111111111111111111111111111111111111112";
/** Common mints priced first in Demo mode when a wallet has more than DEMO_PRICE_LIMIT mints. */
const PRIORITY = new Set([WSOL, "EPjFWdd5AufqSSqeM2qN1xyybapC8G4wEGGkZwyTDt1v", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB"]);

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
/** @param {unknown} a */
export function isSolanaAddress(a) { return typeof a === "string" && SOLANA_ADDRESS.test(a); }

/** @param {string[]} list */
async function lockData(list) {
  const entries = await Promise.all(list.map(async (mint) => {
    const [info, pools] = await Promise.all([
      cgGet("/onchain/networks/solana/tokens/" + mint + "/info").catch(() => null),
      cgGet("/onchain/networks/solana/tokens/" + mint + "/pools?page=1").catch(() => null),
    ]);
    return [mint, { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null }];
  }));
  return Object.fromEntries(entries);
}

/** Full plan: one wallet-balances call, then locks for the largest tokens. @param {string} address */
async function proWallet(address) {
  const balances = await cgGet("/onchain/wallets/" + address + "/balances?networks=solana&per_page=100&value_usd_min=1");
  const list = (balances?.data?.attributes?.balances || [])
    .filter((h) => h.token_type !== "native" && Number(h.value_usd) >= 1)
    .slice(0, LOCK_CHECK_LIMIT).map((h) => h.address);
  return { tier: "pro", lockLimit: LOCK_CHECK_LIMIT, limits: [], ...analyzeWallet(balances, await lockData(list)) };
}

/** @param {any[]} arr @param {number} n */
const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/**
 * Demo plan: holdings from Solana RPC, prices and liquidity from Coingecko's onchain simple
 * price (30 addresses per call on Demo), metadata from the multi-token endpoint.
 * Builds the same shape as the wallet-balances response so the engine is unchanged.
 * @param {string} address
 */
async function demoWallet(address) {
  const { lamports, mints } = await walletTokenAccounts(address);
  const total = mints.length;
  const ordered = [...mints].sort((a, b) => Number(PRIORITY.has(b.mint)) - Number(PRIORITY.has(a.mint)));
  const priced = ordered.slice(0, DEMO_PRICE_LIMIT);
  const ids = [...new Set([WSOL, ...priced.map((m) => m.mint)])];
  const groups = chunks(ids, 30);
  const [prices, metas, decimals] = await Promise.all([
    Promise.all(groups.map((g) => cgGet("/onchain/simple/networks/solana/token_price/" + g.join(",") + "?include_total_reserve_in_usd=true").catch(() => null))),
    Promise.all(groups.map((g) => cgGet("/onchain/networks/solana/tokens/multi/" + g.join(",")).catch(() => null))),
    mintDecimals(priced.map((m) => m.mint)),
  ]);
  /** @type {Record<string,string>} */ const price = {};
  /** @type {Record<string,string>} */ const reserve = {};
  for (const p of prices) { Object.assign(price, p?.data?.attributes?.token_prices || {}); Object.assign(reserve, p?.data?.attributes?.total_reserve_in_usd || {}); }
  /** @type {Record<string, any>} */ const meta = {};
  for (const m of metas) for (const d of m?.data || []) meta[d.attributes?.address] = d.attributes;
  const rows = [];
  const solPrice = Number(price[WSOL]);
  if (lamports > 0 && solPrice) {
    const bal = lamports / 1e9;
    rows.push({ address: NATIVE, token_type: "native", symbol: "SOL", name: "Solana", coingecko_coin_id: "solana", balance: String(bal), price_usd: String(solPrice), value_usd: String(bal * solPrice), total_reserve_in_usd: reserve[WSOL] || null });
  }
  for (const { mint, raw } of priced) {
    const p = Number(price[mint]); const dec = meta[mint]?.decimals ?? decimals[mint];
    if (!p || dec == null) continue;
    const bal = Number(raw) / 10 ** dec;
    const md = meta[mint] || {};
    rows.push({ address: mint, token_type: "spl", symbol: md.symbol || mint.slice(0, 4) + "…", name: md.name || "Unknown token", coingecko_coin_id: md.coingecko_coin_id || null, balance: String(bal), price_usd: String(p), value_usd: String(bal * p), total_reserve_in_usd: reserve[mint] ?? md.total_reserve_in_usd ?? null });
  }
  rows.sort((a, b) => Number(b.value_usd) - Number(a.value_usd));
  const balances = { data: { attributes: { balances: rows.filter((r) => Number(r.value_usd) >= 1).slice(0, 100) } } };
  const lockList = balances.data.attributes.balances.filter((h) => h.token_type !== "native").slice(0, DEMO_LOCK_CHECK_LIMIT).map((h) => h.address);
  const limits = ["Holdings are read from Solana RPC and priced through Coingecko's free Demo plan.", "Freeze, mint and holder checks run for the " + DEMO_LOCK_CHECK_LIMIT + " largest tokens (12 on the full plan)."];
  if (total > DEMO_PRICE_LIMIT) limits.push("This wallet has " + total.toLocaleString("en-US") + " token accounts with a balance; the first " + DEMO_PRICE_LIMIT + " (common tokens first) were priced.");
  return { tier: "demo", lockLimit: DEMO_LOCK_CHECK_LIMIT, limits, ...analyzeWallet(balances, await lockData(lockList)) };
}

/** @param {string} address */
export async function liveWallet(address) {
  return dataPath() === "demo" ? demoWallet(address) : proWallet(address);
}

export function seededWallet() {
  return { tier: "snapshot", lockLimit: LOCK_CHECK_LIMIT, limits: [], ...analyzeWallet(seed.balances, seed.tokens), capturedAt: seed.capturedAt };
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
