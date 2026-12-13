import { test } from "node:test";
import assert from "node:assert/strict";
import { rungRow, ladderSafeBuy, ladderSummary, buildLadder } from "../lib/ladder.js";
import { safeBuyFrom, safeBuyText } from "../lib/prebuy.js";
import { LABELS, sellBasisLabel } from "../lib/labels.js";

const q = (out) => ({ ok: true, outUsd: out, priceImpactPct: 0.001 });
// CBUCKS-like: pool-size model says ~$1,905 is easy, live quotes say only $500 is.
const cbucks = () => [rungRow(100, q(99.1), 94216, true), rungRow(500, q(494), 94216, true), rungRow(980.5, q(957), 94216, true), rungRow(1000, q(976), 94216, true), rungRow(5000, q(4700), 94216, true), rungRow(10000, q(9100), 94216, true)];

test("biggest easy buy comes from live quotes, with the simulator's own 2% rule", () => {
  const rows = cbucks();
  const s = ladderSafeBuy(rows);
  assert.equal(s.usd, 500);
  assert.equal(s.basis, "quote");
  assert.equal(s.next.usd, 980.5);
  assert.equal(ladderSummary(rows).easyUpTo, s.usd, "headline and simulator agree");
});

test("headline, chip and Blink text agree with the simulator", () => {
  const rows = cbucks();
  const d = safeBuyFrom(1905.77, "estimate", ladderSafeBuy(rows));
  const t = safeBuyText({ safeBuyDetail: d });
  assert.equal(t.value, "Up to $500");
  assert.equal(sellBasisLabel(t.basis), LABELS.quoteBacked);
  assert.match(t.sub, /\$500 sells for under a 2% loss/);
  assert.match(t.estimate, /Pool-size estimate: about \$1,905\.77/, "pool-size estimate is kept and shown");
});

test("falls back to the pool-size estimate when quotes are missing", () => {
  const rows = [rungRow(100, null, 94216, true), rungRow(500, { ok: false, reason: "rate_limited" }, 94216, true)];
  assert.equal(ladderSafeBuy(rows), null);
  const d = safeBuyFrom(1905.77, "estimate", null);
  assert.equal(d.usd, 1905.77);
  assert.equal(d.basis, "estimate");
  const t = safeBuyText({ safeBuyDetail: d });
  assert.equal(sellBasisLabel(t.basis), LABELS.estimateFromPool);
  assert.equal(t.value, "about $1,905.77");
});

test("quotes vouch only for sizes they priced; red-flag tokens stay at none", () => {
  const partial = [rungRow(100, q(99.5), 1e6, true), rungRow(500, q(497), 1e6, true), rungRow(1000, { ok: false, reason: "skipped" }, 1e6, true)];
  const s = ladderSafeBuy(partial);
  assert.equal(s.usd, 500); assert.equal(s.atLeast, true);
  assert.equal(safeBuyText({ safeBuyDetail: safeBuyFrom(1e5, "estimate", s) }).value, "At least $500");
  const none = safeBuyFrom(null, "estimate", s);
  assert.equal(safeBuyText({ safeBuyDetail: none }).value, "None: don't count on selling");
});

test("even the smallest size costs 2% or more, or has no route", () => {
  const thin = [rungRow(100, q(90), 2000, true), rungRow(500, q(400), 2000, true)];
  const s = ladderSafeBuy(thin);
  assert.equal(s.usd, null); assert.equal(s.below, 100);
  assert.equal(safeBuyText({ safeBuyDetail: safeBuyFrom(40, "estimate", s) }).value, "Under $100");
  const nr = ladderSafeBuy([rungRow(100, q(99.5), 1e6, true), rungRow(500, { ok: false, reason: "no_route" }, 1e6, true)]);
  assert.equal(nr.usd, 100); assert.equal(nr.next.noRoute, true);
});

test("buildLadder gives the same rows the simulator shows", () => {
  const d = buildLadder({ mint: "M", row: { price_usd: "1", total_reserve_in_usd: "94216", symbol: "X" }, source: "live", fetchedAt: "t", custom: 980.5, list: [100, 500, 980.5], quotes: { 100: q(99.1), 500: q(494), 980.5: q(957) }, limited: false });
  assert.equal(d.rows.length, 3);
  assert.equal(d.summary.easyUpTo, 500);
  assert.equal(ladderSafeBuy(d.rows).usd, 500);
});

test("agoLabel reads fetch times in plain words", async () => {
  const { agoLabel } = await import("../components/format.js");
  const now = Date.parse("2026-12-13T21:00:00Z");
  assert.equal(agoLabel("2026-12-13T20:59:30Z", now), "just now");
  assert.equal(agoLabel("2026-12-13T20:58:00Z", now), "2 min ago");
  assert.equal(agoLabel(null, now), "");
});
