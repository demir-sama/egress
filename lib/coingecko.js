import seed from "../data/seed.json";
import { analyzeWallet, summarizeTrades } from "./egress";

const BASE = "https://pro-api.coingecko.com/api/v3";
export const DEMO_WALLET = seed.wallet;

async function cg(path, timeoutMs = 8000) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("missing_key");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(BASE + path, { headers: { "x-cg-pro-api-key": key, accept: "application/json" }, signal: ctrl.signal, next: { revalidate: 60 } });
    if (!r.ok) throw new Error("cg_" + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

export function isSolanaAddress(a) { return typeof a === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a); }

export async function liveWallet(address) {
  const balances = await cg("/onchain/wallets/" + address + "/balances?networks=solana&per_page=100&value_usd_min=1");
  const list = (balances?.data?.attributes?.balances || []).filter((h) => h.token_type !== "native" && Number(h.value_usd) >= 1).slice(0, 12);
  const tokens = {};
  await Promise.all(list.map(async (h) => {
    const [info, pools] = await Promise.all([
      cg("/onchain/networks/solana/tokens/" + h.address + "/info").catch(() => null),
      cg("/onchain/networks/solana/tokens/" + h.address + "/pools?page=1").catch(() => null),
    ]);
    tokens[h.address] = { info, pools: pools ? { data: (pools.data || []).slice(0, 5) } : null };
  }));
  return analyzeWallet(balances, tokens);
}

export function seededWallet() {
  return { ...analyzeWallet(seed.balances, seed.tokens), capturedAt: seed.capturedAt };
}

export async function tokenTrades(address, positionUsd) {
  try {
    const body = await cg("/onchain/networks/solana/tokens/" + address + "/trades");
    return { source: "live", ...summarizeTrades(body, positionUsd) };
  } catch (e) {
    const rec = seed.trades?.[address];
    if (rec) return { source: "snapshot", capturedAt: seed.tradesCapturedAt, ...summarizeTrades(rec, positionUsd) };
    throw e;
  }
}

export async function walletForCard(address, demo) {
  try { return { source: "live", ...(await liveWallet(address)) }; }
  catch (e) { if (demo || address === DEMO_WALLET) return { source: "snapshot", ...seededWallet() }; throw e; }
}
