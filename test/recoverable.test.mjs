import { test } from "node:test";
import assert from "node:assert/strict";
import { recoverableOf, exitGap, coverageOf, dataLabel, poolPrice, walletConfidence, ageText } from "../lib/recoverable.js";
import { analyzeHolding, analyzeWallet, sellTodayValue } from "../lib/egress.js";

const H = (o) => ({ address: o.a, symbol: o.a, value: o.v, verdict: o.verdict, flags: o.flags || [], est: o.est, locksChecked: o.locks ?? true, reserveKnown: true });
// Known example: six holdings, one per rule.
const A = H({ a: "A", v: 1000, verdict: "walk", est: { basis: "quote", receive: 990, slip: 0.01 } });
const B = H({ a: "B", v: 1000, verdict: "stuck", est: { basis: "quote", receive: 560, slip: 0.44 } });
const C = H({ a: "C", v: 100, verdict: "stuck", flags: [{ level: "red", code: "noroute" }], est: { basis: "estimate", receive: 95, slip: 0.05 } });
const D = H({ a: "D", v: 50, verdict: "unknown", est: { basis: "estimate", receive: 0, slip: 1 } });
const E = H({ a: "E", v: 20, verdict: "stuck", flags: [{ level: "red", code: "thin" }], est: { basis: "estimate", receive: 19, slip: 0.03 } });
const F = H({ a: "F", v: 200, verdict: "squeeze", est: { basis: "estimate", receive: 190, slip: 0.05 } });

test("recoverable rule: one outcome per case", () => {
  assert.deepEqual([A, B, C, D, E, F].map((h) => [recoverableOf(h).usd, recoverableOf(h).kind, recoverableOf(h).rule]), [
    [990, "shortfall", "quote"], [560, "shortfall", "quote-jammed"], [0, "noexit", "blocked:noroute"],
    [0, "unverified", "unknown"], [0, "noexit", "estimate-jammed"], [190, "poolImpact", "estimate"],
  ]);
  assert.match(recoverableOf(B).text, /jammed because the execution shortfall for a full sale is 44\.0%, but that sale would still pay/);
  assert.match(recoverableOf(E).text, /under \$1,000/);
});

test("recoverable never exceeds the shown value (quote above CoinGecko price)", () => {
  assert.equal(recoverableOf(H({ a: "U", v: 100, verdict: "walk", est: { basis: "quote", receive: 100.4, slip: 0 } })).usd, 100);
});

test("thin pool with a live quote still counts the quote; other red flags count $0 even with a quote", () => {
  assert.equal(recoverableOf({ ...E, est: { basis: "quote", receive: 18, slip: 0.1 } }).usd, 18);
  assert.equal(recoverableOf({ ...A, verdict: "stuck", flags: [{ level: "red", code: "impostor" }] }).usd, 0);
  assert.equal(recoverableOf({ ...A, verdict: "stuck", flags: [{ level: "red", code: "honeypot" }] }).usd, 0);
});

test("Exit Gap maths on the known example: totals, exact split, efficiency, exposure", () => {
  const g = exitGap([A, B, C, D, E, F]);
  assert.equal(g.displayed, 2370);
  assert.equal(g.recoverable, 1740);
  assert.equal(g.gap, 630);
  assert.deepEqual(g.split, { shortfall: 450, poolImpact: 10, noExit: 120, unverified: 50 });
  assert.equal(g.split.shortfall + g.split.poolImpact + g.split.noExit + g.split.unverified, g.gap);
  assert.equal(g.efficiency, 1740 / 2370);
  assert.deepEqual(g.exposure, { narrow: 200, jammed: 1120, atRisk: 1320, atRiskShare: 1320 / 2370 });
  assert.deepEqual(g.counts, { walk: 1, squeeze: 1, stuck: 3, unknown: 1 });
  assert.deepEqual(g.topRisks.map((r) => [r.symbol, r.gap]), [["B", 440], ["C", 100], ["D", 50], ["E", 20], ["A", 10]]);
  assert.equal(g.quotedShare, 2000 / 2370);
  assert.equal(g.confidence, "high"); // 84% quoted, 2.1% unverified
});

test("empty wallet: no division by zero", () => {
  const g = exitGap([]);
  assert.equal(g.efficiency, null); assert.equal(g.gap, 0); assert.equal(g.confidence, "none");
});

test("wallet confidence thresholds", () => {
  assert.equal(walletConfidence(0.9, 0.01), "high");
  assert.equal(walletConfidence(0.9, 0.06), "medium");
  assert.equal(walletConfidence(0.4, 0), "low");
});

test("wallet total, sellTodayValue and Exit Gap agree (one number everywhere)", () => {
  const body = { data: { attributes: { wallet_address: "W", balances: [
    { address: "So11111111111111111111111111111111111111112x", symbol: "AAA", token_type: "spl", value_usd: "1000", total_reserve_in_usd: "10000000" },
    { address: "BBB", symbol: "BBB", token_type: "spl", value_usd: "500", total_reserve_in_usd: "2000" },
    { address: "CCC", symbol: "CCC", token_type: "spl", value_usd: "40", total_reserve_in_usd: null },
  ] } } };
  const w = analyzeWallet(body, { BBB: { quote: { ok: true, outUsd: 300 } } });
  const sum = w.holdings.reduce((s, h) => s + sellTodayValue(h), 0);
  assert.equal(w.sellToday, w.exitGap.recoverable);
  assert.ok(Math.abs(sum - w.sellToday) < 1e-9);
  const bbb = w.holdings.find((h) => h.symbol === "BBB");
  assert.equal(bbb.verdict, "stuck"); assert.equal(bbb.recoverable.usd, 300); assert.equal(bbb.recoverable.rule, "quote-jammed");
  assert.equal(w.holdings.find((h) => h.symbol === "CCC").recoverable.kind, "unverified");
});

test("pool price fallback picks the deepest pool that prices the token, as base or quote", () => {
  const m = "MINT";
  const body = { data: [
    { attributes: { name: "X / SOL", address: "p1", base_token_price_usd: "0.0003", reserve_in_usd: "14000" }, relationships: { base_token: { data: { id: "solana_MINT" } }, quote_token: { data: { id: "solana_SOL" } } } },
    { attributes: { name: "USD1 / X", address: "p2", quote_token_price_usd: "0.0002", reserve_in_usd: "20000" }, relationships: { base_token: { data: { id: "solana_USD1" } }, quote_token: { data: { id: "solana_MINT" } } } },
    { attributes: { name: "junk", base_token_price_usd: null, reserve_in_usd: "90000" }, relationships: { base_token: { data: { id: "solana_MINT" } } } },
  ] };
  assert.deepEqual(poolPrice(body, m), { price: 0.0002, pool: "USD1 / X", poolAddress: "p2" });
  assert.equal(poolPrice({ data: [] }, m), null);
});

test("pool-priced holdings never get High confidence", () => {
  assert.equal(recoverableOf({ ...A, priceSource: "pool" }).confidence, "medium");
});

test("data labels: live, cached with age, estimate, unavailable, sample", () => {
  const now = Date.parse("2026-12-13T16:00:00Z");
  const d = { source: "live", fetchedAt: "2026-12-13T15:59:30Z" };
  assert.deepEqual(dataLabel({ basis: "quote" }, d, "2026-12-13T15:59:30Z", now), { key: "live", text: "Live quote" });
  assert.deepEqual(dataLabel({ basis: "quote" }, d, "2026-12-13T15:48:00Z", now), { key: "cached", text: "Cached quote · 12 min old" });
  assert.equal(dataLabel({ basis: "estimate" }, d, null, now).key, "estimate");
  assert.equal(dataLabel({ basis: "none" }, d, null, now).key, "unavailable");
  assert.equal(dataLabel({ basis: "quote" }, { source: "snapshot" }, null, now).key, "sample");
  assert.equal(ageText(3 * 3600e3), "3 h");
});

test("coverage notes say plainly what was left out", () => {
  const hs = Array.from({ length: 100 }, (_, i) => ({ est: { basis: i < 8 ? "quote" : "estimate" }, quote: i < 10 ? { ok: i < 8 } : null, locksChecked: i < 12 }));
  const c = coverageOf({ holdings: hs, quoteLimit: 10, capped: true, cap: 100 });
  assert.equal(c.quoted, 8); assert.equal(c.locksChecked, 12); assert.equal(c.capped, true);
  assert.ok(c.notes.some((n) => /Only the 100 largest holdings/.test(n)));
  assert.ok(c.notes.some((n) => /8 came back with a price, 2 without/.test(n)));
  assert.ok(c.notes.some((n) => /12 of 100 tokens/.test(n)));
});

test("analyzeHolding carries the quote time and the recoverable rule", () => {
  const h = analyzeHolding({ address: "Q", symbol: "Q", token_type: "spl", value_usd: "100", total_reserve_in_usd: "1000000" }, { quote: { ok: true, outUsd: 99, at: "2026-12-13T15:00:00Z" } });
  assert.equal(h.quote.at, "2026-12-13T15:00:00Z");
  assert.equal(h.recoverable.usd, 99);
});

test("price-uncertain bucket: quote proceeds still count, the rest is set aside, and shown = recoverable + gap + uncertain", () => {
  const U = { ...H({ a: "U", v: 400, verdict: "squeeze", est: { basis: "quote", receive: 100, slip: 0.75 } }), refPrice: { uncertain: true } };
  const V = { ...H({ a: "V", v: 60, verdict: "squeeze", est: { basis: "estimate", receive: 55, slip: 0.08 } }), refPrice: { uncertain: true } };
  assert.deepEqual([recoverableOf(U).usd, recoverableOf(U).kind], [100, "priceUncertain"]);
  assert.deepEqual([recoverableOf(V).usd, recoverableOf(V).kind], [0, "priceUncertain"]);
  const g = exitGap([A, B, C, D, E, F, U, V]);
  assert.equal(g.priceUncertain, 360);
  assert.ok(Math.abs(g.displayed - (g.recoverable + g.gap + g.priceUncertain)) < 1e-9);
  assert.ok(Math.abs(g.gap - (g.split.shortfall + g.split.poolImpact + g.split.noExit + g.split.unverified)) < 1e-9);
  assert.equal(g.gap, 630, "the headline gap is the same as without the disputed tokens");
  assert.ok(!g.topRisks.some((r) => r.address === "U"));
});
