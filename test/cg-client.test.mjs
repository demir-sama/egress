import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const KEYS = ["CG_DEMO_KEY", "COINGECKO_DEMO_API_KEY", "COINGECKO_API_KEY", "COINGECKO_PLAN", "COINGECKO_TIER"];
let cg, calls;
const real = globalThis.fetch;
/** @param {(url:string, headers:Record<string,string>) => {status:number, body:any}} handler */
function mock(handler) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    const h = init?.headers || {};
    calls.push({ url: String(url), headers: h });
    const { status, body } = handler(String(url), h);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}
beforeEach(async () => {
  for (const k of KEYS) delete process.env[k];
  cg = await import("../lib/cg-client.js");
  cg._resetCache();
  globalThis.fetch = real;
});
const ok = (v = { data: [] }) => ({ status: 200, body: v });

test("Demo is primary: demo host and demo header, analyst key untouched", async () => {
  process.env.CG_DEMO_KEY = "demo-secret"; process.env.COINGECKO_API_KEY = "pro-secret";
  mock(() => ok());
  assert.equal(cg.currentTier(), "demo");
  await cg.cgGet("/onchain/networks/solana/tokens/x/info");
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.startsWith("https://api.coingecko.com/api/v3/"));
  assert.equal(calls[0].headers["x-cg-demo-api-key"], "demo-secret");
  assert.equal(calls[0].headers["x-cg-pro-api-key"], undefined);
  assert.equal(cg.cgStats().demo, 1); assert.equal(cg.cgStats().pro, 0);
});
test("COINGECKO_PLAN=analyst makes the Analyst plan primary", async () => {
  process.env.CG_DEMO_KEY = "d"; process.env.COINGECKO_API_KEY = "p"; process.env.COINGECKO_PLAN = "analyst";
  assert.equal(cg.currentTier(), "pro");
});
test("Demo rate limit (429) falls back to Analyst for that call and cools Demo down", async () => {
  process.env.CG_DEMO_KEY = "d"; process.env.COINGECKO_API_KEY = "p";
  mock((url) => url.startsWith("https://api.coingecko.com") ? { status: 429, body: { status: { error_message: "rate limit" } } } : ok({ data: "from-pro" }));
  const v = await cg.cgGet("/a/info");
  assert.equal(v.data, "from-pro");
  assert.equal(calls.length, 2); // no 429 retry when a backup exists
  assert.equal(cg.cgStats().fallbacks, 1);
  assert.equal(cg.currentTier(), "pro"); // Demo cooling down
  assert.ok(cg.cgStats().demoCooldownSec > 0 && cg.cgStats().demoCooldownSec <= 60);
  await cg.cgGet("/b/info");
  assert.ok(calls.slice(2).every((c) => c.url.startsWith("https://pro-api.coingecko.com")));
});
test("monthly credits exhausted puts Demo on a long cooldown", async () => {
  process.env.CG_DEMO_KEY = "d"; process.env.COINGECKO_API_KEY = "p";
  mock((url) => url.startsWith("https://api.coingecko.com") ? { status: 429, body: { status: { error_message: "You have exceeded your monthly credit limit" } } } : ok());
  await cg.cgGet("/c/info");
  assert.ok(cg.cgStats().demoCooldownSec > 3000);
});
test("an Analyst-only endpoint on Demo falls back without blaming the Demo key", async () => {
  process.env.CG_DEMO_KEY = "d"; process.env.COINGECKO_API_KEY = "p";
  mock((url) => url.startsWith("https://api.coingecko.com") ? { status: 401, body: { status: { error_message: "This request is exclusive to Analyst plan or above subscribers only." } } } : ok({ data: 1 }));
  await cg.cgGet("/onchain/wallets/x/balances");
  assert.equal(cg.cgStats().demoCooldownSec, 0);
  assert.equal(cg.currentTier(), "demo");
});
test("a rejected Demo key (400) switches to Analyst for 10 minutes", async () => {
  process.env.CG_DEMO_KEY = "bad"; process.env.COINGECKO_API_KEY = "p";
  mock((url) => url.startsWith("https://api.coingecko.com") ? { status: 400, body: { error: "If you are using Pro API key, change root URL" } } : ok());
  await cg.cgGet("/d/info");
  assert.equal(cg.currentTier(), "pro");
});
test("pinned calls (wallet balances) go straight to the Analyst plan", async () => {
  process.env.CG_DEMO_KEY = "d"; process.env.COINGECKO_API_KEY = "p";
  mock(() => ok());
  await cg.cgGet("/onchain/wallets/x/balances", { tier: "pro" });
  assert.equal(calls.length, 1); assert.ok(calls[0].url.startsWith("https://pro-api"));
  process.env.COINGECKO_API_KEY = "";
  await assert.rejects(cg.cgGet("/onchain/wallets/y/balances", { tier: "pro" }), /missing_key/);
});
test("without a backup, a Demo 429 surfaces as an error (callers show a friendly message)", async () => {
  process.env.CG_DEMO_KEY = "d";
  mock(() => ({ status: 429, body: { status: { error_message: "slow down" } } }));
  await assert.rejects(cg.cgGet("/e/info"), (e) => e.status === 429);
});
test("no keys: missing_key, tier none", async () => {
  assert.equal(cg.currentTier(), "none");
  await assert.rejects(cg.cgGet("/x"), /missing_key/);
});
test("cache: Demo plan keeps info/pools 30 min, trades 10 min, prices 5 min; Analyst-primary 60 s", async () => {
  process.env.CG_DEMO_KEY = "d";
  assert.equal(cg.ttlFor("/onchain/networks/solana/tokens/m/info"), 30 * 60_000);
  assert.equal(cg.ttlFor("/onchain/networks/solana/tokens/m/pools?page=1"), 30 * 60_000);
  assert.equal(cg.ttlFor("/onchain/networks/solana/pools/p/trades?token=m"), 10 * 60_000);
  assert.equal(cg.ttlFor("/onchain/simple/networks/solana/token_price/a,b"), 5 * 60_000);
  process.env.COINGECKO_PLAN = "analyst"; process.env.COINGECKO_API_KEY = "p";
  assert.equal(cg.ttlFor("/onchain/networks/solana/tokens/m/info"), 60_000);
});
test("cache hits cost no upstream calls and identical in-flight calls share one", async () => {
  process.env.CG_DEMO_KEY = "d";
  mock(() => ok({ data: 1 }));
  await Promise.all([cg.cgGet("/z/info"), cg.cgGet("/z/info"), cg.cgGet("/z/info")]);
  await cg.cgGet("/z/info");
  assert.equal(calls.length, 1);
  assert.ok(cg.cgStats().cacheHits >= 1);
});
test("planSince reports which plan served calls; stats never contain key material", async () => {
  process.env.CG_DEMO_KEY = "sekret-demo"; process.env.COINGECKO_API_KEY = "sekret-pro";
  mock(() => ok());
  const before = cg.cgStats();
  await cg.cgGet("/q/info");
  assert.equal(cg.planSince(before), "demo");
  assert.equal(cg.planSince(cg.cgStats()), "cache");
  assert.doesNotMatch(JSON.stringify(cg.cgStats()), /sekret/);
});
test("errors carry no key material", async () => {
  process.env.CG_DEMO_KEY = "sekret-demo";
  mock(() => ({ status: 500, body: { error: "boom" } }));
  await assert.rejects(cg.cgGet("/err/info"), (e) => !String(e.message + e.detail).includes("sekret"));
});
