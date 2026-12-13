// Records pool trades (crowd check) and Jupiter quotes for the demo wallet into data/seed.json.
// Usage: COINGECKO_API_KEY=... node scripts/record-crowd.mjs  (key read from env; never written)
import fs from "node:fs";
import { pickMainPool } from "../lib/egress.js";
import { quoteToUsdc, toRaw } from "../lib/jupiter.js";
const file = new URL("../data/seed.json", import.meta.url);
const seed = JSON.parse(fs.readFileSync(file, "utf8"));
const key = process.env.COINGECKO_API_KEY;
if (!key) throw new Error("COINGECKO_API_KEY missing");
const get = async (p) => { const r = await fetch("https://pro-api.coingecko.com/api/v3" + p, { headers: { "x-cg-pro-api-key": key } }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
seed.crowd = {};
for (const [mint, t] of Object.entries(seed.tokens)) {
  const main = pickMainPool(t.pools);
  if (!main) continue;
  const body = await get("/onchain/networks/solana/pools/" + main.address + "/trades?token=" + mint);
  const slim = { data: body.data.map((d) => ({ attributes: { tx_from_address: d.attributes.tx_from_address, kind: d.attributes.kind, volume_in_usd: d.attributes.volume_in_usd, block_timestamp: d.attributes.block_timestamp } })) };
  seed.crowd[mint] = { crowd: slim, crowdPool: main };
  console.log(mint.slice(0, 6), main.name, slim.data.length);
}
const rows = seed.balances.data.attributes.balances.filter((h) => Number(h.value_usd) >= 1).sort((a, b) => b.value_usd - a.value_usd).slice(0, 10);
seed.quotes = {};
for (const h of rows) { seed.quotes[h.address] = await quoteToUsdc(h.address, h.balance_raw || toRaw(h.balance, h.decimals)); console.log(h.symbol, JSON.stringify(seed.quotes[h.address])); }
seed.crowdCapturedAt = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(seed));
