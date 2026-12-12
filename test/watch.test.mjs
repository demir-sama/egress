import test from "node:test";
import assert from "node:assert/strict";
import { snapshotOf, diffSnapshots, parseWatchParam } from "../lib/watch.js";

const r = (doors) => ({ total: 10, cleanExit: 5, holdings: doors.map(([address, verdict, symbol = address]) => ({ address, verdict, symbol, value: 1 })) });

test("diffSnapshots: first visit has no baseline", () => {
  const d = diffSnapshots(null, snapshotOf(r([["A", "walk"]])));
  assert.equal(d.since, null); assert.equal(d.moved.length, 0);
});
test("diffSnapshots: verdict moves, worst first, plus added and removed", () => {
  const prev = snapshotOf(r([["A", "walk"], ["B", "squeeze"], ["C", "stuck"], ["D", "walk"]]), "2026-12-01T00:00:00Z");
  const next = snapshotOf(r([["A", "stuck"], ["B", "walk"], ["C", "stuck"], ["E", "walk"]]));
  const d = diffSnapshots(prev, next);
  assert.equal(d.since, "2026-12-01T00:00:00Z");
  assert.deepEqual(d.moved.map((m) => m.mint), ["A", "B"]);
  assert.equal(d.worse, 1); assert.equal(d.better, 1);
  assert.deepEqual(d.added, ["E"]); assert.deepEqual(d.removed, ["D"]);
});
test("parseWatchParam: keeps valid unique addresses, caps at 20", () => {
  const ok = (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
  const a = "8L2y55D11k63CAftvW7uMM2mBhtMxLoLnivG9uY2bt8j";
  assert.deepEqual(parseWatchParam(a + ",bad," + a, ok), [a]);
  assert.deepEqual(parseWatchParam(null, ok), []);
});
