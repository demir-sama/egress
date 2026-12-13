import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compactRung, costAt, exitTrend, verdictChanges, backfillSeries, alertFor, shardOf, isWatchableMint, SEED_MINTS, SHARDS, SNAP_SIZES, WATCH_CAP } from "../lib/history.js";
import { rungRow } from "../lib/ladder.js";

const q = (out, jpi) => ({ ok: true, outUsd: out, priceImpactPct: jpi, at: "t" });
const snap = (at, verdict, rungs, id = 1) => ({ id, at, verdict, rungs });
const R = (usd, quote, reserve = 1e6) => compactRung(rungRow(usd, quote, reserve, true));

test("compactRung keeps the three measurements under their own names", () => {
  const r = R(1000, q(990, 0.004));
  assert.equal(r.basis, "quote"); assert.equal(r.measure, "executionShortfall");
  assert.ok(Math.abs(r.es - 0.01) < 1e-12); assert.equal(r.jpi, 0.004); assert.ok(r.epi > 0 && r.epi !== r.es);
  const e = R(1000, { ok: false, reason: "rate_limited" });
  assert.equal(e.measure, "estimatedPoolImpact"); assert.equal(e.es, null); assert.equal(e.jpi, null);
  const nr = R(1000, { ok: false, reason: "no_route" });
  assert.equal(nr.basis, "noroute");
});

test("costAt returns the verdict-driving cost with its name; Jupiter price impact rides along only for quotes", () => {
  const s = snap("2026-12-14T01:00:00Z", "walk", [R(100, q(99.9, 0.0005)), R(1000, { ok: false, reason: "skipped" }), R(10000, { ok: false, reason: "no_route" })]);
  assert.deepEqual(Object.keys(costAt(s, 100)), ["kind", "value", "jpi"]);
  assert.equal(costAt(s, 100).kind, "executionShortfall"); assert.equal(costAt(s, 100).jpi, 0.0005);
  assert.equal(costAt(s, 1000).kind, "estimatedPoolImpact"); assert.equal(costAt(s, 1000).jpi, null);
  assert.equal(costAt(s, 10000).kind, "noRoute");
  assert.equal(costAt(s, 5000).kind, null);
});

test("exitTrend: harder, easier, steady, and never compares different measurements", () => {
  const a = snap("2026-12-14T01:00:00Z", "walk", [R(1000, q(990, 0.004))]);
  const b = snap("2026-12-15T01:00:00Z", "squeeze", [R(1000, q(960, 0.03))]);
  const t = exitTrend([a, b]);
  assert.equal(t.direction, "harder"); assert.equal(t.measure, "executionShortfall"); assert.ok(Math.abs(t.delta - 0.03) < 1e-12);
  assert.equal(exitTrend([b, a]).direction, "easier");
  const c = snap("2026-12-15T01:00:00Z", "walk", [R(1000, q(989, 0.9))]); // Jupiter impact jumps, shortfall barely moves
  assert.equal(exitTrend([a, c]).direction, "steady", "Jupiter price impact never drives the trend");
  const est = snap("2026-12-15T01:00:00Z", "walk", [R(1000, { ok: false, reason: "skipped" }, 50000)]);
  const m = exitTrend([a, est]);
  assert.equal(m.direction, "unknown"); assert.match(m.why, /different measurement/);
  assert.equal(exitTrend([a]).direction, "unknown");
  assert.match(exitTrend([a]).why, /two daily checks/);
});

test("exitTrend: losing a route is harder, finding one is easier", () => {
  const ok = snap("2026-12-14T01:00:00Z", "walk", [R(1000, q(990, 0.004))]);
  const nr = snap("2026-12-15T01:00:00Z", "stuck", [R(1000, { ok: false, reason: "no_route" })]);
  assert.equal(exitTrend([ok, nr]).direction, "harder");
  assert.equal(exitTrend([nr, ok]).direction, "easier");
  assert.equal(exitTrend([nr, nr]).direction, "steady");
});

test("verdictChanges lists each change in order", () => {
  const s = ["walk", "walk", "squeeze", "stuck", "stuck"].map((v, i) => snap("2026-12-1" + i + "T01:00:00Z", v, []));
  assert.deepEqual(verdictChanges(s).map((c) => c.from + ">" + c.to), ["walk>squeeze", "squeeze>stuck"]);
});

test("backfill is oldest first, drops today's unfinished candle, and is labelled backfill", () => {
  const list = [[1797379200, 1, 1, 1, 1.3, 50], [1797292800, 1, 1, 1, 1.2, 40], [1797206400, 1, 1, 1, 1.1, 30]];
  const b = backfillSeries(list);
  assert.equal(b.length, 2); assert.equal(b[0].close, 1.1); assert.equal(b[1].vol, 40);
  assert.ok(b.every((d) => d.source === "backfill"));
  assert.equal(b[0].t, 1797206400 * 1000);
});

test("in-app alerts: verdict change first, then a cost move of 1 point or more on the same measurement", () => {
  const latest = snap("2026-12-15T01:00:00Z", "squeeze", [R(1000, q(960, 0.03))], 9);
  assert.deepEqual(alertFor(latest, { id: 3, verdict: "walk", cost: 0.01, kind: "executionShortfall" }), { type: "verdict", from: "walk", to: "squeeze" });
  const a = alertFor(latest, { id: 3, verdict: "squeeze", cost: 0.01, kind: "executionShortfall" });
  assert.equal(a.type, "cost"); assert.equal(a.measure, "executionShortfall");
  assert.equal(alertFor(latest, { id: 3, verdict: "squeeze", cost: 0.01, kind: "estimatedPoolImpact" }), null, "different measurement, no alert");
  assert.equal(alertFor(latest, { id: 9, verdict: "walk" }), null, "already seen");
  assert.equal(alertFor(latest, null), null);
});

test("watch list rules: valid mints only, stable shards, seeds and cap", () => {
  assert.ok(isWatchableMint("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"));
  assert.ok(!isWatchableMint("11111111111111111111111111111111"));
  assert.ok(!isWatchableMint("not a mint")); assert.ok(!isWatchableMint(null));
  for (const m of SEED_MINTS) { assert.ok(isWatchableMint(m)); const s = shardOf(m); assert.ok(s >= 0 && s < SHARDS); assert.equal(shardOf(m), s); }
  assert.deepEqual(SNAP_SIZES, [100, 1000, 10000]); assert.equal(WATCH_CAP, 150);
});

test("vercel.json: one daily cron per shard (Hobby allows once a day)", () => {
  const j = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(j.crons.length, SHARDS);
  j.crons.forEach((c, i) => { assert.equal(c.path, "/api/cron/snapshot?shard=" + i); assert.match(c.schedule, /^0 \d+ \* \* \*$/); });
});
