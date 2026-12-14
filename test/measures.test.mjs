import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeHolding, measuresOf, REFERENCE_LABEL } from "../lib/egress.js";
import { rungRow } from "../lib/ladder.js";
import { recoverableOf } from "../lib/recoverable.js";

// Execution shortfall, Jupiter price impact and estimated pool impact are three different numbers. These tests keep them apart.
const NOW = Date.parse("2026-12-13T00:00:00Z");
const row = (o) => ({ address: "Mint1111111111111111111111111111111", symbol: "TKN", name: "Token", token_type: "spl", value_usd: "10000", total_reserve_in_usd: "5000000", ...o });
const hold = (o, extra = {}) => analyzeHolding(row(o), extra, NOW);

test("execution shortfall = CoinGecko price x balance minus quoted proceeds, in $ and %", () => {
  const h = hold({}, { quote: { ok: true, outUsd: 9900, priceImpactPct: 0.005 } });
  const m = h.measures;
  assert.equal(m.reference, REFERENCE_LABEL);
  assert.equal(REFERENCE_LABEL, "CoinGecko price × balance");
  const s = m.executionShortfall;
  assert.equal(s.referenceUsd, 10000); assert.equal(s.proceedsUsd, 9900); assert.equal(s.usd, 100); assert.ok(Math.abs(s.pct - 0.01) < 1e-12);
  assert.equal(m.verdictMeasure, "executionShortfall");
  assert.ok(Math.abs(h.est.slip - 0.01) < 1e-12, "the door's cost is the shortfall, not Jupiter's figure");
});

test("Jupiter price impact is kept exactly as reported and never drives the verdict", () => {
  // Jupiter says 0.1%, but the quote pays 5% less than CoinGecko's price: the verdict follows the shortfall.
  const a = hold({}, { quote: { ok: true, outUsd: 9500, priceImpactPct: 0.001 } });
  assert.equal(a.measures.jupiterPriceImpact, 0.001);
  assert.equal(a.verdict, "squeeze");
  // Jupiter says 100% (its cap), but the quote pays 99%: still Open, and the raw 1 is kept, not rewritten.
  const b = hold({}, { quote: { ok: true, outUsd: 9900, priceImpactPct: 1 } });
  assert.equal(b.measures.jupiterPriceImpact, 1);
  assert.equal(b.verdict, "walk");
  // Same shortfall, different Jupiter figures: same verdict and same cost.
  const c = hold({}, { quote: { ok: true, outUsd: 9900, priceImpactPct: 0.3 } });
  assert.equal(c.verdict, b.verdict); assert.equal(c.est.slip, b.est.slip);
  // Missing field stays null rather than zero.
  assert.equal(hold({}, { quote: { ok: true, outUsd: 9900 } }).measures.jupiterPriceImpact, null);
});

test("estimated pool impact is used only when no live quote exists", () => {
  const h = hold({ value_usd: "100000", total_reserve_in_usd: "1000000" });
  const m = h.measures;
  assert.equal(m.executionShortfall, null);
  assert.equal(m.jupiterPriceImpact, null);
  assert.ok(Math.abs(m.estimatedPoolImpact.pct - 100000 / 1100000) < 1e-12);
  assert.equal(m.verdictMeasure, "estimatedPoolImpact");
  // With a quote, the model is still computed but not the verdict measure.
  const q = hold({ value_usd: "100000", total_reserve_in_usd: "1000000" }, { quote: { ok: true, outUsd: 99500, priceImpactPct: 0.004 } });
  assert.ok(q.measures.estimatedPoolImpact.pct > 0.05);
  assert.equal(q.measures.verdictMeasure, "executionShortfall");
  assert.equal(q.verdict, "walk", "a 0.5% shortfall wins over a 9% pool-impact estimate");
});

test("red flags override all three measurements", () => {
  const h = hold({}, { quote: { ok: false, reason: "no_route" } });
  assert.equal(h.measures.verdictMeasure, "flag");
  assert.equal(h.measures.executionShortfall, null);
});

test("labels never mix: each text names only its own measurement", () => {
  const q = hold({}, { quote: { ok: true, outUsd: 9500, priceImpactPct: 0.001 } });
  assert.match(q.reason, /Less than screen price/); assert.doesNotMatch(q.reason, /pool impact/i);
  assert.doesNotMatch(q.reason, /Jupiter price impact/);
  assert.equal(recoverableOf(q).kind, "shortfall");
  const e = hold({ value_usd: "100000", total_reserve_in_usd: "1000000" });
  assert.match(e.reason, /Estimated pool impact/); assert.doesNotMatch(e.reason, /shortfall/i);
  assert.equal(recoverableOf(e).kind, "poolImpact");
  for (const h of [q, e]) assert.doesNotMatch(h.reason + recoverableOf(h).text, /(?<!Jupiter |pool )price impact/i, "no unnamed 'price impact'");
});

test("sell simulator rows carry the three measurements separately", () => {
  const q = rungRow(1000, { ok: true, outUsd: 990, priceImpactPct: 0.004, at: "t" }, 1e6, true);
  assert.equal(q.measure, "executionShortfall");
  assert.deepEqual(q.executionShortfall, { usd: 10, pct: 0.01 });
  assert.equal(q.jupiterPriceImpact, 0.004);
  assert.ok(q.estimatedPoolImpact > 0 && q.estimatedPoolImpact !== q.executionShortfall.pct);
  const e = rungRow(100, { ok: false, reason: "http_429" }, 40000, true);
  assert.equal(e.measure, "estimatedPoolImpact");
  assert.equal(e.executionShortfall, null); assert.equal(e.jupiterPriceImpact, null);
  const capped = rungRow(1000, { ok: true, outUsd: 950, priceImpactPct: 1, at: "t" }, 1e6, true);
  assert.equal(capped.jupiterPriceImpact, 1, "reported as-is, even when Jupiter caps it");
  assert.ok(Math.abs(capped.executionShortfall.pct - 0.05) < 1e-12);
});

test("UI and docs use the exact names", () => {
  const files = ["components/HoldingCard.js", "components/Ladder.js", "app/methodology/page.js", "README.md"].map((f) => readFileSync(new URL("../" + f, import.meta.url), "utf8"));
  for (const s of files) for (const name of ["Less than screen price", "Jupiter price impact", "Estimated pool impact"]) assert.ok(s.includes(name) || s.includes(name.toLowerCase()), name);
});
