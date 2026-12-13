import { test } from "node:test";
import assert from "node:assert/strict";
import { safeSellCandidates, safeSellSizes, safeSellFromRows } from "../lib/safe-sell.js";
import { rungRow } from "../lib/ladder.js";
import { nextStep } from "../lib/plain.js";
import { icon } from "../lib/action-meta.js";

const q = (out) => ({ ok: true, outUsd: out, priceImpactPct: 0.01 });
const holding = (over = {}) => ({ address: "M", symbol: "CBUCKS", verdict: "stuck", value: 3000, priceUsd: 0.001, decimals: 6, reserve: 94216, reserveKnown: true, quote: { ok: true, outUsd: 2700 }, est: { sellableAt2: 1909.26, slip: 0.1, receive: 2700 }, sellableBasis: "estimate", flags: [], recoverable: { usd: 1909.26 }, ...over });

test("only narrow or jammed holdings with a live quote and more than the estimate can sell get extra quotes", () => {
  const hs = [holding(), holding({ address: "W", verdict: "walk" }), holding({ address: "N", quote: null }), holding({ address: "S", value: 50 }), holding({ address: "A", est: { sellableAt2: 5000 } })];
  assert.deepEqual(safeSellCandidates(hs).map((h) => h.address), ["M"]);
  assert.deepEqual(safeSellSizes(3000), [100, 500, 1000]);
});

test("the wallet next step uses the live-quote size, not the pool estimate (the Blink clash)", () => {
  const rows = [rungRow(100, q(99.2), 94216, true), rungRow(500, q(494), 94216, true), rungRow(1000, q(976), 94216, true)];
  const ss = safeSellFromRows(rows, 1909.26);
  assert.equal(ss.usd, 500);
  const h = holding({ safeSell: ss });
  const text = nextStep(h);
  assert.match(text, /Sell at most \$500 at a time \(backed by a live quote\)/);
  assert.doesNotMatch(text, /1,909/);
});

test("without live quotes the pool-size estimate stays as the fallback", () => {
  const text = nextStep(holding());
  assert.match(text, /1,909\.26/);
  assert.match(text, /estimate from pool size/);
});

test("even $100 costs 2% or more: says so, from the quote", () => {
  const ss = safeSellFromRows([rungRow(100, q(80), 2000, true), rungRow(500, q(300), 2000, true)], 40);
  assert.equal(ss.usd, null);
  assert.match(nextStep(holding({ safeSell: ss })), /Even selling \$100 at a time costs 2% or more \(backed by a live quote\)/);
});

test("Blink icon is an absolute .png URL", () => {
  assert.equal(icon("door"), "https://egress-exit.vercel.app/api/actions/icon/door.png");
  assert.match(icon("squeeze"), /^https:\/\/.+\.png$/);
});
