import { test } from "node:test";
import assert from "node:assert/strict";
import { rungRow, sizes, scenarioRows, ladderSummary, entryResult, RUNGS } from "../lib/ladder.js";
import { estimateExit } from "../lib/egress.js";

test("sizes: fixed rungs plus a custom amount, sorted and deduplicated", () => {
  assert.deepEqual(sizes(null), [100, 500, 1000, 5000, 10000]);
  assert.deepEqual(sizes(2500), [100, 500, 1000, 2500, 5000, 10000]);
  assert.deepEqual(sizes(1000), [...RUNGS]);
  assert.deepEqual(sizes(1882.567), [100, 500, 1000, 1882.57, 5000, 10000]);
});

test("a live quote prices the size; recovery = quote / value", () => {
  const r = rungRow(1000, { ok: true, outUsd: 990, priceImpactPct: 0.004, at: "t" }, 1e6, true);
  assert.equal(r.basis, "quote"); assert.equal(r.receive, 990); assert.equal(r.efficiency, 0.99);
  assert.ok(Math.abs(r.executionShortfall.pct - 0.01) < 1e-12); assert.equal(r.measure, "executionShortfall"); assert.deepEqual(r.notes, []);
  assert.ok(r.model && r.model.loss > 0);
});

test("Jupiter's 100% price impact is flagged as a cap and the paid amount is used", () => {
  const r = rungRow(100, { ok: true, outUsd: 99.1, priceImpactPct: 1 }, 4000, true);
  assert.equal(r.receive, 99.1); assert.deepEqual(r.notes, ["impact100"]);
  // a quote that really pays almost nothing: the 100% is close to real, and the note says so
  assert.deepEqual(rungRow(100, { ok: true, outUsd: 0.5, priceImpactPct: 1 }, 4000, true).notes, ["impact100-real"]);
  assert.equal(ladderSummary([rungRow(100, { ok: false, reason: "no_route" }, 1000, true), rungRow(500, { ok: false, reason: "no_route" }, 1000, true)]).line, "Jupiter found no way to sell this token for USDC at any of these sizes right now.");
});

test("a quote above CoinGecko's price is capped at 100% recovery and noted", () => {
  const r = rungRow(100, { ok: true, outUsd: 104, priceImpactPct: 0 }, 1e6, true);
  assert.equal(r.receive, 100); assert.equal(r.efficiency, 1); assert.deepEqual(r.notes, ["above"]);
});

test("missing quote falls back to a labelled estimate; no route is zero; no data is unknown", () => {
  const e = rungRow(5000, { ok: false, reason: "rate_limited" }, 200000, true);
  assert.equal(e.basis, "estimate"); assert.equal(e.why, "rate_limited");
  assert.equal(e.receive, estimateExit(5000, 200000).receive);
  const n = rungRow(5000, { ok: false, reason: "no_route" }, 200000, true);
  assert.deepEqual([n.basis, n.receive, n.efficiency], ["noroute", 0, 0]);
  const u = rungRow(5000, null, 0, false);
  assert.deepEqual([u.basis, u.receive, u.efficiency], ["none", null, null]);
});

test("known example: $100 into a $20,000 token side (CoinGecko token total $20,000) loses 100/(20000+100)", () => {
  const r = rungRow(100, null, 20000, true);
  assert.ok(Math.abs(r.estimatedPoolImpact - 100 / 20100) < 1e-12); assert.equal(r.executionShortfall, null); assert.equal(r.measure, "estimatedPoolImpact");
});

test("hypothetical scenarios only lower recovery, and only exist with a liquidity figure", () => {
  const s = scenarioRows([100, 10000], 100000);
  assert.equal(s.length, 2);
  const base = 1 - estimateExit(10000, 100000).slip;
  assert.ok(s[0].points[1].efficiency < base && s[1].points[1].efficiency < s[0].points[1].efficiency);
  assert.deepEqual(scenarioRows([100], 0), []);
});

test("summary: plain line and the largest size that stays under 2% loss", () => {
  const rows = [rungRow(100, { ok: true, outUsd: 99.9 }, 0, false), rungRow(1000, { ok: true, outUsd: 985 }, 0, false), rungRow(10000, { ok: true, outUsd: 9000 }, 0, false)];
  const s = ladderSummary(rows);
  assert.equal(s.easyUpTo, 1000); // 98.5% at $1,000 is under a 2% loss
  assert.equal(s.line, "Selling $100 returns about 99.9% of its value; selling $10,000 returns about 90.0%.");
  assert.equal(ladderSummary([rungRow(100, null, 0, false)]).easyUpTo, null);
});

test("entry price result is hypothetical maths on the user's number", () => {
  assert.deepEqual(entryResult(2, 500, 900), { cost: 1000, receive: 900, pnl: -100, pnlPct: -0.1 });
  assert.equal(entryResult(0, 500, 900), null);
  assert.equal(entryResult(2, 500, null), null);
});
