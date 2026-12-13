// Records real CoinGecko data for one public wallet into data/seed.json (the labelled sample).
// Usage: COINGECKO_API_KEY=... node scripts/record-seed.mjs <wallet>   then   node scripts/record-crowd.mjs
// The key is read from the environment and never written. Nothing is edited by hand.
import fs from "node:fs";
const key = process.env.COINGECKO_API_KEY;
const wallet = process.argv[2];
if (!key) throw new Error("COINGECKO_API_KEY missing");
if (!wallet) throw new Error("usage: node scripts/record-seed.mjs <wallet>");
const get = async (p) => {
  const r = await fetch("https://pro-api.coingecko.com/api/v3" + p, { headers: { "x-cg-pro-api-key": key, accept: "application/json" } });
  return { status: r.status, body: r.ok ? await r.json() : null };
};
const bal = await get("/onchain/wallets/" + wallet + "/balances?networks=solana&per_page=100&value_usd_min=1");
if (bal.status !== 200) throw new Error("balances " + bal.status);
const tokens = {};
const trades = {};
for (const h of bal.body.data.attributes.balances) {
  if (h.token_type === "native") continue;
  const [info, pools, tr] = await Promise.all([
    get("/onchain/networks/solana/tokens/" + h.address + "/info"),
    get("/onchain/networks/solana/tokens/" + h.address + "/pools?page=1"),
    get("/onchain/networks/solana/tokens/" + h.address + "/trades"),
  ]);
  tokens[h.address] = { info: info.body, pools: pools.body ? { data: (pools.body.data || []).slice(0, 5) } : null };
  if (tr.body) trades[h.address] = { data: (tr.body.data || []).map((t) => ({ attributes: { kind: t.attributes.kind, volume_in_usd: t.attributes.volume_in_usd, block_timestamp: t.attributes.block_timestamp } })) };
  console.log(h.symbol, info.status, pools.status, tr.status);
}
const now = new Date().toISOString();
fs.writeFileSync(new URL("../data/seed.json", import.meta.url), JSON.stringify({ capturedAt: now, wallet, balances: bal.body, tokens, trades, tradesCapturedAt: now }));
console.log("ok", now);
