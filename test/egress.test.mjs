import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateExit, isImpostor, buildFlags, classify, analyzeHolding, analyzeWallet, summarizeTrades, THRESHOLDS, CANONICAL } from "../lib/egress.js";

const NOW = Date.parse("2026-12-13T00:00:00Z");
const row = (o) => ({ address: "Mint1111111111111111111111111111111", symbol: "TKN", name: "Token", token_type: "spl", value_usd: "100", total_reserve_in_usd: "1000000", ...o });

test("estimateExit: constant-product math", () => {
  const e = estimateExit(1000, 50000); // T = 50,000: the token total is the pool side, not halved
  assert.ok(Math.abs(e.slip - 1000 / 51000) < 1e-12);
  assert.ok(Math.abs(e.receive - 1000 * (1 - 1000 / 51000)) < 1e-9);
  assert.ok(Math.abs(e.sellableAt2 - (0.02 * 50000) / 0.98) < 1e-9);
  assert.equal(e.openFraction, 1);
});
test("estimateExit: no liquidity means fully stuck; zero position is harmless", () => {
  assert.deepEqual(estimateExit(50, 0), { slip: 1, receive: 0, sellableAt2: 0, openFraction: 0 });
  assert.equal(estimateExit(0, 0).slip, 0);
  assert.equal(estimateExit(-5, "abc").slip, 0);
});
test("estimateExit: the 2% capacity really costs 2%", () => {
  const e = estimateExit(10, 2_000_000);
  const at = estimateExit(e.sellableAt2, 2_000_000);
  assert.ok(Math.abs(at.slip - THRESHOLDS.walkMaxSlip) < 1e-12);
});
test("isImpostor: copies of USDT are caught, the real mint and native SOL are not", () => {
  assert.equal(isImpostor({ symbol: "USDT", address: CANONICAL.USDT, token_type: "spl" }), false);
  assert.equal(isImpostor({ symbol: "usdt ", address: "Fake111111111111111111111111111111", token_type: "spl" }), true);
  assert.equal(isImpostor({ symbol: "SOL", address: "11111111111111111111111111111111", token_type: "native" }), false);
  assert.equal(isImpostor({ symbol: "SOL", address: CANONICAL.SOL, token_type: "spl" }), false);
  assert.equal(isImpostor({ symbol: "PEPE", address: "x", token_type: "spl" }), false);
});
test("buildFlags: deep verified stablecoin authorities are info, not blockers", () => {
  const h = row({ symbol: "USDC", address: CANONICAL.USDC, total_reserve_in_usd: "300000000", coingecko_coin_id: "usd-coin" });
  const f = buildFlags(h, { freeze_authority: "yes", mint_authority: "yes", gt_verified: true }, 400);
  assert.ok(f.every((x) => x.level === "info" || x.level === "ok"));
});
test("buildFlags: unknown token with freeze authority is red; thin liquidity is red", () => {
  const f = buildFlags(row({ total_reserve_in_usd: "500" }), { freeze_authority: "yes" }, 30);
  assert.ok(f.some((x) => x.code === "freeze" && x.level === "red"));
  assert.ok(f.some((x) => x.code === "thin" && x.level === "red"));
});
test("buildFlags: listed but shallow token with freeze authority is amber, not red", () => {
  const f = buildFlags(row({ symbol: "EURC", total_reserve_in_usd: "900000", coingecko_coin_id: "euro-coin" }), { freeze_authority: "yes", gt_verified: true }, 300);
  assert.ok(f.some((x) => x.code === "freeze" && x.level === "amber"));
  assert.ok(!f.some((x) => x.level === "red"));
});
test("buildFlags: impostor of a deep ticker never gets softened", () => {
  const f = buildFlags(row({ symbol: "USDC", total_reserve_in_usd: "90000000", coingecko_coin_id: null }), { freeze_authority: "yes", gt_verified: false }, 100);
  assert.ok(f.some((x) => x.code === "impostor" && x.level === "red"));
  assert.ok(f.some((x) => x.code === "freeze" && x.level === "red"));
});
test("classify: thresholds and precedence", () => {
  assert.equal(classify({ slip: 0.01 }, []).verdict, "walk");
  assert.equal(classify({ slip: 0.05 }, []).verdict, "squeeze");
  assert.equal(classify({ slip: 0.2 }, []).verdict, "stuck");
  assert.equal(classify({ slip: 0.001 }, [{ level: "amber", code: "young", text: "Oldest pool is under 7 days old" }]).verdict, "squeeze");
  assert.equal(classify({ slip: 0.001 }, [{ level: "red", code: "honeypot", text: "x" }]).verdict, "stuck");
  assert.equal(classify({ slip: 0.001 }, [{ level: "info", code: "mint", text: "x" }]).verdict, "walk");
});
test("analyzeHolding: pool age uses the oldest pool and the injected clock", () => {
  const pools = { data: [
    { attributes: { address: "p1", name: "A/SOL", reserve_in_usd: "10", pool_created_at: "2026-12-10T00:00:00Z" }, relationships: { dex: { data: { id: "raydium" } } } },
    { attributes: { address: "p2", name: "A/USDC", reserve_in_usd: "20", pool_created_at: "2026-11-13T00:00:00Z" } },
  ] };
  const h = analyzeHolding(row({}), { pools }, NOW);
  assert.equal(Math.round(h.ageDays), 30);
  assert.equal(h.pools[0].dex, "raydium");
  assert.equal(h.locksChecked, false);
});
test("analyzeWallet: totals, counts, dust filter and clean-exit sum", () => {
  const body = { data: { attributes: { wallet_address: "W", balances: [
    row({ address: "a", value_usd: "1000", total_reserve_in_usd: "100000000" }),
    row({ address: "b", value_usd: "500", total_reserve_in_usd: "400" }),
    row({ address: "c", value_usd: "0.5" }),
  ] } } };
  const w = analyzeWallet(body, {}, NOW);
  assert.equal(w.holdings.length, 2);
  assert.equal(w.total, 1500);
  assert.deepEqual(w.counts, { walk: 1, squeeze: 0, stuck: 1, unknown: 0 });
  assert.equal(w.cleanExit, 1000);
  assert.equal(w.uncheckedLocks, 2);
});
test("analyzeWallet: empty or malformed responses do not throw", () => {
  assert.equal(analyzeWallet(null).holdings.length, 0);
  assert.equal(analyzeWallet({ data: {} }).total, 0);
});
test("summarizeTrades: largest/median sell and notes", () => {
  const t = (kind, v, ts) => ({ attributes: { kind, volume_in_usd: String(v), block_timestamp: ts } });
  const s = summarizeTrades({ data: [t("sell", 10, "2026-12-12T00:00:00Z"), t("sell", 50, "2026-12-12T02:00:00Z"), t("buy", 99, "2026-12-12T01:00:00Z")] }, 100);
  assert.equal(s.largestSell, 50); assert.equal(s.sells, 2); assert.equal(s.spanHours, 2);
  assert.match(s.note, /2\.0× the largest recent sell/);
  assert.match(summarizeTrades({ data: [] }, 1).note, /No recent trades/);
  const busy = { data: Array.from({ length: 300 }, (_, i) => t("sell", 1, new Date(NOW + i * 10).toISOString())) };
  assert.match(summarizeTrades(busy, 1e6).note, /trades so often/);
});
test("recorded demo snapshot analyses into all three verdicts", () => {
  const seed = JSON.parse(readFileSync(new URL("../data/seed.json", import.meta.url), "utf8"));
  const w = analyzeWallet(seed.balances, seed.tokens, Date.parse(seed.capturedAt));
  assert.ok(w.holdings.length >= 5);
  assert.ok(w.counts.walk > 0 && w.counts.squeeze > 0 && w.counts.stuck > 0);
  assert.equal(w.counts.unknown, 0);
});
