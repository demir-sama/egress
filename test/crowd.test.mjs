import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crowdStats, crowdVerdict, crowdFlag, headcountLine, pickMainPool, quoteExit, analyzeHolding, analyzeWallet, sellTodayValue, classify, CROWD, THRESHOLDS } from "../lib/egress.js";
import { toRaw } from "../lib/jupiter.js";

const tr = (w, kind, v, ts = "2026-12-12T10:00:00Z") => ({ attributes: { tx_from_address: w, kind, volume_in_usd: String(v), block_timestamp: ts } });
const row = (o) => ({ address: "Mint1111111111111111111111111111111", symbol: "TKN", name: "Token", token_type: "spl", value_usd: "100", total_reserve_in_usd: "1000000", ...o });

test("crowdStats: trades vs unique wallets, top-5 share, both-sides wallets", () => {
  const data = [tr("A", "buy", 50), tr("A", "sell", 50), tr("B", "buy", 10), tr("C", "sell", 5), tr("D", "buy", 5), tr("E", "buy", 5), tr("F", "buy", 25)];
  const s = crowdStats({ data });
  assert.equal(s.trades, 7);
  assert.equal(s.wallets, 6);
  assert.equal(s.bothSides, 1);
  assert.equal(s.volume, 150);
  assert.ok(Math.abs(s.top5Share - 145 / 150) < 1e-12); // A100 F25 B10 C5 D5 (E5 left out)
  assert.equal(s.dots[0].w, "A");
});
test("crowdStats: empty and malformed input", () => {
  const s = crowdStats(null);
  assert.equal(s.trades, 0); assert.equal(s.wallets, 0); assert.equal(s.top5Share, 0);
  assert.equal(crowdVerdict(s), "empty");
  assert.equal(headcountLine(s), "No trades in the last 24 hours.");
});
test("crowdVerdict: thresholds at their edges", () => {
  const mk = (trades, wallets, top5Share) => ({ trades, wallets, top5Share });
  assert.equal(crowdVerdict(mk(CROWD.emptyMaxTrades - 1, 9, 0.2)), "empty");
  assert.equal(crowdVerdict(mk(50, CROWD.emptyMaxWallets - 1, 0.2)), "empty");
  assert.equal(crowdVerdict(mk(300, CROWD.partyMaxWallets - 1, 0.2)), "party");
  assert.equal(crowdVerdict(mk(300, 120, CROWD.partyTop5Share)), "party");
  assert.equal(crowdVerdict(mk(300, CROWD.partyMaxWallets, CROWD.partyTop5Share - 0.01)), "packed");
  assert.equal(crowdVerdict(null), null);
});
test("headcountLine: real numbers, says wallets", () => {
  assert.equal(headcountLine({ trades: 300, wallets: 19, top5Share: 0.5 }), "300 trades. Only 19 wallets.");
  assert.equal(headcountLine({ trades: 300, wallets: 140, top5Share: 0.3 }), "300 trades from 140 wallets.");
  assert.equal(headcountLine({ trades: 300, wallets: 103, top5Share: 0.73 }), "300 trades. The 5 busiest wallets made 73% of the volume.");
  assert.doesNotMatch(headcountLine({ trades: 3, wallets: 1, top5Share: 1 }), /people/i);
});
test("crowdFlag: thin crowd narrows (amber), deep listed assets get info only, never red", () => {
  const thin = { trades: 300, wallets: 12, top5Share: 0.9 };
  assert.equal(crowdFlag(thin, false).level, "amber");
  assert.equal(crowdFlag(thin, true).level, "info");
  assert.equal(crowdFlag({ trades: 300, wallets: 200, top5Share: 0.2 }, false), null);
  for (const s of [thin, { trades: 0, wallets: 0, top5Share: 0 }]) assert.doesNotMatch(crowdFlag(s, false).text, /people|wash/i);
});
test("crowd flag downgrades an open door to narrow, never to jammed", () => {
  const data = Array.from({ length: 40 }, (_, i) => tr("W" + (i % 6), i % 2 ? "buy" : "sell", 10));
  const h = analyzeHolding(row({ value_usd: "100", total_reserve_in_usd: "1000000" }), { crowd: { data } });
  assert.equal(h.crowd.verdict, "party");
  assert.equal(h.verdict, "squeeze");
  assert.match(h.reason, /Few traders/);
});
test("pickMainPool: busiest pool wins over a spoof pool reporting huge reserve", () => {
  const pools = { data: [
    { attributes: { address: "spoof", name: "FAKE / SOL", reserve_in_usd: "1800000000", volume_usd: { h24: "4000000" } } },
    { attributes: { address: "real", name: "SOL / USDC", reserve_in_usd: "14000000", volume_usd: { h24: "31000000" } } },
  ] };
  assert.equal(pickMainPool(pools).address, "real");
  assert.equal(pickMainPool({ data: [] }), null);
});
test("quoteExit: implied cost from a live quote", () => {
  assert.deepEqual(quoteExit({ ok: true, outUsd: 98 }, 100), { slip: 0.020000000000000018, receive: 98 });
  assert.equal(quoteExit({ ok: true, outUsd: 105 }, 100).slip, 0);
  assert.equal(quoteExit({ ok: false, reason: "error" }, 100), null);
  assert.equal(quoteExit(null, 100), null);
});
test("live quote overrides the estimate for the verdict; no quote is Estimate only", () => {
  const thin = row({ value_usd: "1000", total_reserve_in_usd: "20000" }); // estimate: 1000/(10000+1000) = 9.1% -> narrow
  assert.equal(analyzeHolding(thin, {}).verdict, "squeeze");
  assert.equal(analyzeHolding(thin, {}).est.basis, "estimate");
  const q = analyzeHolding(thin, { quote: { ok: true, outUsd: 990 } });
  assert.equal(q.est.basis, "quote"); assert.equal(q.verdict, "walk");
  assert.equal(q.est.sellableAt2, 1000);
  assert.match(q.reason, /live Jupiter quote/);
  assert.equal(analyzeHolding(thin, { quote: { ok: true, outUsd: 700 } }).verdict, "stuck");
});
test("Jupiter no-route jams the door; a failed quote does not", () => {
  assert.equal(analyzeHolding(row({}), { quote: { ok: false, reason: "no_route" } }).verdict, "stuck");
  assert.equal(analyzeHolding(row({}), { quote: { ok: false, reason: "rate_limited" } }).verdict, "walk");
});
test("missing liquidity data is Unknown, never Walk out", () => {
  const h = analyzeHolding(row({ total_reserve_in_usd: null }), {});
  assert.equal(h.verdict, "unknown");
  assert.match(h.reason, /^Unknown/);
  assert.ok(!h.flags.some((f) => f.code === "thin"));
  assert.equal(analyzeHolding(row({ total_reserve_in_usd: undefined, symbol: "USDC" }), {}).verdict, "stuck"); // impostor still jams
  assert.equal(analyzeHolding(row({ total_reserve_in_usd: null }), { quote: { ok: true, outUsd: 99.5 } }).verdict, "walk");
  assert.equal(analyzeHolding(row({ total_reserve_in_usd: "0" }), {}).verdict, "stuck");
});
test("sellToday: quote > estimate > zero for jammed and unknown", () => {
  const body = { data: { attributes: { balances: [
    row({ address: "a", value_usd: "1000", total_reserve_in_usd: "100000000" }),
    row({ address: "b", value_usd: "500", total_reserve_in_usd: "400" }),
    row({ address: "c", value_usd: "200", total_reserve_in_usd: null }),
  ] } } };
  const w = analyzeWallet(body, { a: { quote: { ok: true, outUsd: 995 } } });
  assert.deepEqual(w.counts, { walk: 1, squeeze: 0, stuck: 1, unknown: 1 });
  assert.equal(w.sellToday, 995);
  assert.equal(w.total, 1700);
  assert.equal(w.unknownValue, 200);
  assert.equal(w.quoted, 1);
  assert.equal(sellTodayValue({ verdict: "unknown", est: { basis: "estimate" }, value: 5, flags: [] }), 0);
});
test("classify: 2% and 10% boundaries are inclusive for the better door", () => {
  assert.equal(classify({ slip: THRESHOLDS.walkMaxSlip }, []).verdict, "walk");
  assert.equal(classify({ slip: THRESHOLDS.squeezeMaxSlip }, []).verdict, "squeeze");
});
test("toRaw: decimals without float overflow", () => {
  assert.equal(toRaw(1.5, 6), "1500000");
  assert.equal(toRaw(1e9, 9), "1000000000000000000");
  assert.equal(toRaw(0, 6), "0");
  assert.equal(toRaw("abc", 6), "0");
});
test("recorded demo snapshot: crowd + quotes produce a headcount and live-quote doors", () => {
  const seed = JSON.parse(readFileSync(new URL("../data/seed.json", import.meta.url), "utf8"));
  const tokens = { ...seed.tokens };
  for (const [m, v] of Object.entries(seed.crowd)) tokens[m] = { ...tokens[m], ...v };
  for (const [m, q] of Object.entries(seed.quotes)) tokens[m] = { ...(tokens[m] || {}), quote: q };
  const w = analyzeWallet(seed.balances, tokens, Date.parse(seed.capturedAt));
  assert.ok(w.quoted >= 5);
  assert.ok(w.holdings.some((h) => h.crowd && h.crowd.headline));
  assert.ok(w.sellToday > 0 && w.sellToday <= w.total);
  assert.ok(w.holdings.every((h) => ["walk", "squeeze", "stuck", "unknown"].includes(h.verdict)));
});
