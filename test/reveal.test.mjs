import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeHolding, analyzeWallet, sellTodayValue } from "../lib/egress.js";
import { holdingGap, pickReveal, revealBasis, buildReveal, REVEAL } from "../lib/reveal.js";
import { plainReason, nextStep } from "../lib/plain.js";
import { liveOrSample } from "../lib/fallback.js";

const NOW = Date.parse("2026-12-13T00:00:00Z");
const row = (o) => ({ address: "Mint1111111111111111111111111111111", symbol: "TKN", name: "Token", token_type: "spl", value_usd: "100", total_reserve_in_usd: "5000000", ...o });
const hold = (o, extra = {}) => analyzeHolding(row(o), extra, NOW);
const wallet = (rows, tokens = {}) => analyzeWallet({ data: { attributes: { wallet_address: "W", balances: rows } } }, tokens, NOW);
const LIVE = { source: "live", fetchedAt: "2026-12-13T01:23:46.780Z" };

test("reveal: gap is value minus sell-today, never invented", () => {
  const h = hold({ value_usd: "1000", total_reserve_in_usd: "60000" }); // thin pool: big impact
  const g = holdingGap(h);
  assert.equal(g.value, 1000);
  assert.equal(g.get, sellTodayValue(h));
  assert.ok(Math.abs(g.gap - (1000 - g.get)) < 1e-9);
  assert.ok(g.get >= 0 && g.get <= g.value);
});

test("reveal: picks the biggest real gap in dollars", () => {
  const w = wallet([
    row({ address: "A1111111111111111111111111111111", symbol: "AAA", value_usd: "5000" }),                                  // open, no gap
    row({ address: "B1111111111111111111111111111111", symbol: "BBB", value_usd: "20", total_reserve_in_usd: "500" }),       // jammed: gap 20
    row({ address: "C1111111111111111111111111111111", symbol: "CCC", value_usd: "400", total_reserve_in_usd: "8000" }),     // costly: gap about 36
  ]);
  const r = buildReveal({ ...LIVE, ...w });
  assert.equal(r.status, "gap");
  const all = w.holdings.map((h) => [h.symbol, holdingGap(h)]);
  const max = Math.max(...all.filter(([, g]) => g && g.gap >= REVEAL.minGapUsd && g.share >= REVEAL.minGapShare).map(([, g]) => g.gap));
  assert.equal(r.gap, max);
  assert.equal(r.holding.symbol, "CCC");
  assert.equal(r.value, 400);
});

test("reveal: a big open holding with a tiny cost is not a gap, even if it is more dollars", () => {
  const usdc = hold({ symbol: "AAA", value_usd: "10000" }, { quote: { ok: true, outUsd: 9990 } }); // $10 (0.1%) cost
  const trapped = hold({ symbol: "JUNK", value_usd: "6", total_reserve_in_usd: "200" });
  assert.ok(holdingGap(usdc).gap > holdingGap(trapped).gap);
  assert.equal(pickReveal([usdc, trapped]).holding.symbol, "JUNK");
});

test("reveal: jammed impostor with zero sellable counts, and says so honestly", () => {
  const imp = hold({ symbol: "USDT", address: "Fake1111111111111111111111111111", value_usd: "3.17", total_reserve_in_usd: "400" }, { quote: { ok: false, reason: "no_route" } });
  const g = holdingGap(imp);
  assert.equal(g.get, 0); assert.equal(g.gap, 3.17);
  const r = buildReveal({ ...LIVE, ...wallet([row({ symbol: "USDT", address: "Fake1111111111111111111111111111", value_usd: "3.17", total_reserve_in_usd: "400" })], { Fake1111111111111111111111111111: { quote: { ok: false, reason: "no_route" } } }) });
  assert.equal(r.status, "gap"); assert.equal(r.get, 0); assert.equal(r.basis.kind, "quote");
});

test("reveal: no real gap gives the none state with counts, not a made-up number", () => {
  const w = wallet([row({ symbol: "AAA", value_usd: "5000" }), row({ address: "B1111111111111111111111111111111", symbol: "BBB", value_usd: "800" })]);
  const r = buildReveal({ ...LIVE, ...w });
  assert.equal(r.status, "none"); assert.equal(r.checked, 2); assert.equal(r.unknown, 0);
  assert.equal(buildReveal({ ...LIVE, holdings: [] }).status, "none");
  assert.equal(buildReveal(null).status, "none");
});

test("reveal: gaps under $1 or under 2% do not count", () => {
  const pennies = hold({ value_usd: "1.5" }, { quote: { ok: true, outUsd: 1.0 } }); // 33% lost but only $0.50
  assert.ok(holdingGap(pennies).share > REVEAL.minGapShare && holdingGap(pennies).gap < REVEAL.minGapUsd);
  assert.equal(pickReveal([pennies]), null);
  const cheap = hold({ value_usd: "100" }, { quote: { ok: true, outUsd: 99 } }); // $1 but only 1%
  assert.equal(pickReveal([cheap]), null);
});

test("reveal: unknown doors have no measured gap and are not picked", () => {
  const unk = hold({ value_usd: "900", total_reserve_in_usd: null });
  assert.equal(unk.verdict, "unknown");
  assert.equal(holdingGap(unk), null);
  const r = buildReveal({ ...LIVE, ...wallet([row({ value_usd: "900", total_reserve_in_usd: null })]) });
  assert.equal(r.status, "none"); assert.equal(r.unknown, 1); assert.equal(r.checked, 0);
});

test("label: live quote, estimate and sample, each with its time", () => {
  const quoted = hold({}, { quote: { ok: true, outUsd: 50 } });
  const noRoute = hold({}, { quote: { ok: false, reason: "no_route" } });
  const est = hold({ total_reserve_in_usd: "300" });
  const limited = hold({ total_reserve_in_usd: "300" }, { quote: { ok: false, reason: "rate_limited" } });
  assert.deepEqual(revealBasis(LIVE, quoted), { kind: "quote", at: LIVE.fetchedAt });
  assert.deepEqual(revealBasis(LIVE, noRoute), { kind: "quote", at: LIVE.fetchedAt });
  assert.deepEqual(revealBasis(LIVE, est), { kind: "estimate", at: LIVE.fetchedAt });
  assert.deepEqual(revealBasis(LIVE, limited), { kind: "estimate", at: LIVE.fetchedAt }); // a failed quote is not a quote
  assert.deepEqual(revealBasis({ ...LIVE, quoted: 3 }, null), { kind: "quote", at: LIVE.fetchedAt }); // no gap: judged by how the wallet was checked
  assert.deepEqual(revealBasis({ ...LIVE, quoted: 0 }, null), { kind: "estimate", at: LIVE.fetchedAt });
  assert.deepEqual(revealBasis({ source: "snapshot", capturedAt: "2026-12-12T23:02:03.785Z" }, quoted), { kind: "sample", at: "2026-12-12T23:02:03.785Z" });
  assert.deepEqual(revealBasis({ source: "snapshot" }, est), { kind: "sample", at: null });
});

// The recorded snapshot, built the same way lib/coingecko.js seededWallet() does.
const seed = JSON.parse(readFileSync(new URL("../data/seed.json", import.meta.url), "utf8"));
function sampleWallet() {
  const tokens = { ...seed.tokens };
  for (const [m, v] of Object.entries(seed.crowd || {})) tokens[m] = { ...(tokens[m] || {}), ...v };
  const merged = { ...tokens };
  for (const [m, q] of Object.entries(seed.quotes || {})) merged[m] = { ...(merged[m] || {}), quote: q };
  return { source: "snapshot", capturedAt: seed.capturedAt, ...analyzeWallet(seed.balances, merged, Date.parse(seed.capturedAt)) };
}

test("snapshot fallback: the recorded sample gives a reveal labelled sample, with its recorded time", () => {
  const d = sampleWallet();
  assert.ok(d.holdings.length > 0);
  const r = buildReveal(d);
  assert.equal(r.status, "gap");
  assert.equal(r.basis.kind, "sample");
  assert.equal(r.basis.at, seed.capturedAt);
  // the numbers come straight from the recorded holding
  assert.equal(r.value, r.holding.value);
  assert.equal(r.get, Math.min(r.holding.value, sellTodayValue(r.holding)));
  for (const h of d.holdings) { const g = holdingGap(h); if (g && g.gap >= REVEAL.minGapUsd && g.share >= REVEAL.minGapShare) assert.ok(g.gap <= r.gap + 1e-12); }
});

test("recorded sample: the demo wallet's biggest gap is a real quoted jam worth thousands", () => {
  const r = buildReveal(sampleWallet());
  assert.equal(r.status, "gap");
  assert.equal(r.holding.verdict, "stuck");
  assert.ok(r.gap > 1000, "gap " + r.gap);
  assert.ok(r.get > 0 && r.get < r.value, "a jam that still pays something is shown as such");
});

test("fallback helper: live wins, errors and timeouts fall back to the sample", async () => {
  const ok = await liveOrSample(async () => "live", () => "sample", 200);
  assert.deepEqual(ok, { ok: true, value: "live" });
  const bad = await liveOrSample(async () => { throw new Error("boom"); }, () => "sample", 200);
  assert.equal(bad.ok, false); assert.equal(bad.value, "sample"); assert.equal(bad.reason, "error");
  const slow = await liveOrSample(() => new Promise((r) => setTimeout(() => r("late"), 300)), () => "sample", 30);
  assert.equal(slow.ok, false); assert.equal(slow.value, "sample"); assert.equal(slow.reason, "timeout");
});

test("plain wording: every verdict gets one reason and one next step without jargon", () => {
  const cases = [
    hold({ symbol: "USDT", address: "Fake1111111111111111111111111111", total_reserve_in_usd: "400" }),
    hold({}, { quote: { ok: false, reason: "no_route" } }),
    hold({ total_reserve_in_usd: "300" }),
    hold({ value_usd: "1000", total_reserve_in_usd: "60000" }),
    hold({}),
    hold({ total_reserve_in_usd: null }),
    hold({ total_reserve_in_usd: "100000000" }, { info: { data: { attributes: { holders: { distribution_percentage: { top_10: 80, "11_20": 5, "21_40": 5, rest: 10 } } } } } }),
  ];
  for (const h of cases) {
    const r = plainReason(h), n = nextStep(h);
    assert.ok(r.length > 10 && r.length < 200, r); assert.ok(n.length > 10, n);
    assert.doesNotMatch(r + n, /price impact|constant|slippage|mint authority|\bundefined\b|NaN/i, r + " | " + n);
  }
  assert.match(plainReason(cases[0]), /not the real USDT/);
  assert.match(plainReason(cases[1]), /no way to sell/);
  assert.match(nextStep(cases[4]), /all of it in one go/);
  assert.match(nextStep(cases[1]), /worth \$0/);
  assert.match(plainReason(cases[5]), /could not find enough price data/);
  // the $0 advice only appears when the sell-today number is $0
  const thinQuoted = hold({ value_usd: "72", total_reserve_in_usd: "400" }, { quote: { ok: true, outUsd: 0.45 } });
  assert.equal(thinQuoted.verdict, "stuck"); assert.ok(sellTodayValue(thinQuoted) > 0);
  assert.doesNotMatch(nextStep(thinQuoted), /worth \$0/);
  assert.match(nextStep(thinQuoted), /Sell at most/);
  const warned = hold({ total_reserve_in_usd: "100000000" }, { info: { data: { attributes: { holders: { distribution_percentage: { top_10: 80, "11_20": 5, "21_40": 5, rest: 10 } } } } } });
  assert.equal(warned.verdict, "squeeze"); assert.match(nextStep(warned), /read the warning/);
  assert.match(plainReason(cases[6]), /few wallets hold most/i);
});
