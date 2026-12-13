import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { cgGet, _resetCache, keylessAllowed, KEYLESS } from "../lib/cg-client.js";

const clear = () => { for (const k of ["CG_DEMO_KEY", "COINGECKO_DEMO_API_KEY", "COINGECKO_API_KEY", "COINGECKO_TIER", "COINGECKO_PLAN", "COINGECKO_KEYLESS"]) delete process.env[k]; };
beforeEach(() => { clear(); _resetCache(); });

test("COINGECKO_KEYLESS=1: a fresh clone tries CoinGecko's public API without a key header", async () => {
  process.env.COINGECKO_KEYLESS = "1";
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url, headers: init.headers }); return new Response(JSON.stringify({ data: { attributes: { symbol: "Bonk" } } }), { status: 200 }); };
  assert.equal(keylessAllowed(), true);
  const j = await cgGet("/onchain/networks/solana/tokens/abc");
  assert.equal(j.data.attributes.symbol, "Bonk");
  assert.equal(seen[0].url, KEYLESS.host + "/onchain/networks/solana/tokens/abc");
  assert.ok(!Object.keys(seen[0].headers).some((h) => /api-key/.test(h)));
});

test("endpoints that need a key fail with a plain needs_key message", async () => {
  process.env.COINGECKO_KEYLESS = "1";
  globalThis.fetch = async () => new Response("{}", { status: 401 });
  await assert.rejects(cgGet("/onchain/search/pools?query=bonk"), (e) => e.message === "needs_key");
});

test("one polite retry on a keyless 429", async () => {
  process.env.COINGECKO_KEYLESS = "1";
  let n = 0;
  globalThis.fetch = async () => (++n === 1 ? new Response("{}", { status: 429 }) : new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
  const j = await cgGet("/onchain/networks/solana/tokens/xyz");
  assert.equal(j.ok, 1); assert.equal(n, 2);
});

test("by default (no opt-in) a fresh clone gets missing_key, never a guess", async () => {
  await assert.rejects(cgGet("/onchain/networks/solana/tokens/q"), (e) => e.message === "missing_key");
});
