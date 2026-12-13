import { test } from "node:test";
import assert from "node:assert/strict";
import { rungRow, ladderSafeBuy } from "../lib/ladder.js";
import { safeBuyFrom } from "../lib/prebuy.js";
import { tokenSafeSell, tokenSafeSellSummary, tokenNextStep, tokenSafeSellWhy, tokenSafeSellAmount, tokenSafeSellLabel, NO_QUOTE_LABEL } from "../lib/token-safe-sell.js";
import { LABELS } from "../lib/labels.js";

const q = (out) => ({ ok: true, outUsd: out, priceImpactPct: 0.001 });
const rows = () => [rungRow(100, q(99.1), 94216, true), rungRow(500, q(494), 94216, true), rungRow(980.5, q(957), 94216, true), rungRow(1000, q(976), 94216, true), rungRow(5000, q(4700), 94216, true), rungRow(10000, q(9100), 94216, true)];
const holding = (o = {}) => ({ symbol: "CBUCKS", address: "X", verdict: "walk", value: 972.72, priceUsd: 1, sellableBasis: "estimate", est: { sellableAt2: 1905.77, basis: "quote", slip: 0.013, receive: 960 }, flags: [], ...o });
const answer = (h, ladderRows, estimate = 1905.77) => ({ holding: h, ladder: ladderRows ? { rows: ladderRows } : null, safeBuyDetail: safeBuyFrom(estimate, h.sellableBasis, ladderRows ? ladderSafeBuy(ladderRows) : null) });

test("token check: top summary, Next step and Why? panel agree on the live-quote amount", () => {
  const h = holding();
  const r = answer(h, rows());
  const s = tokenSafeSell(r);
  assert.equal(s.basis, "quote");
  assert.equal(s.source, "ladder");
  assert.equal(s.usd, 500, "same 2% ladder rule as the sell simulator");
  const top = tokenSafeSellSummary(r);
  const why = tokenSafeSellWhy(s);
  const next = tokenNextStep(h, s);
  assert.equal(top.value, "Up to $500");
  assert.equal(why.amount, top.value, "Why? shows the same amount as the summary");
  assert.equal(top.label, LABELS.quoteBacked);
  assert.equal(why.label, LABELS.quoteBacked);
  assert.match(next, /Sell up to \$500 at a time \(backed by a live quote\)/, "Next step names the same amount");
  assert.doesNotMatch(next, /estimate/i);
  assert.match(why.evidence, /Not the recommended amount.*pool-size estimate: about \$1,905\.77/);
});

test("token check: when the live amount covers the whole position, Next step says all of it and still names the live amount", () => {
  const h = holding();
  const big = [rungRow(100, q(99.5), 94216, true), rungRow(500, q(497), 94216, true), rungRow(1000, q(990), 94216, true), rungRow(5000, q(4950), 94216, true)];
  const r = answer(h, big);
  const s = tokenSafeSell(r);
  assert.equal(s.allOfIt, true);
  assert.equal(tokenSafeSellSummary(r).value, tokenSafeSellWhy(s).amount);
  assert.match(tokenNextStep(h, s), /^You can sell all of it in one go \(backed by a live quote\): at least \$5,000/);
});

test("token check: even the smallest quoted size costs 2% or more", () => {
  const h = holding({ verdict: "stuck", value: 781.68, est: { sellableAt2: 82.95, basis: "quote", slip: 0.2, receive: 625 } });
  const thin = [rungRow(100, q(91.6), 2000, true), rungRow(500, q(400), 2000, true)];
  const r = answer(h, thin, 82.95);
  const s = tokenSafeSell(r);
  assert.equal(tokenSafeSellSummary(r).value, "Under $100");
  assert.equal(tokenSafeSellWhy(s).amount, "Under $100");
  assert.match(tokenNextStep(h, s), /Even selling \$100 at a time costs 2% or more \(backed by a live quote\)/);
});

test("token check: no live quotes falls back to the pool estimate, labelled, in all three places", () => {
  const h = holding({ verdict: "squeeze", value: 5000, est: { sellableAt2: 1905.77, basis: "estimate", slip: 0.05, receive: 4750 } });
  const r = answer(h, null);
  const s = tokenSafeSell(r);
  assert.equal(s.basis, "estimate");
  assert.equal(s.source, "estimate");
  const top = tokenSafeSellSummary(r);
  const why = tokenSafeSellWhy(s);
  assert.equal(top.value, "about $1,905.77");
  assert.equal(why.amount, top.value);
  assert.equal(top.label, NO_QUOTE_LABEL);
  assert.equal(why.label, NO_QUOTE_LABEL);
  assert.equal(NO_QUOTE_LABEL, "Estimate from pool size (no live quote)");
  assert.equal(why.evidence, null, "no separate evidence line: the estimate is the amount itself");
  assert.match(tokenNextStep(h, s), /Sell up to \$1,905\.77 at a time \(estimate from pool size \(no live quote\)\)/);
});

test("token check: a live quote that shows the whole position sells under 2% backs 'all of it', not the pool estimate", () => {
  const h = holding({ sellableBasis: "quote", value: 972.72, est: { sellableAt2: 972.72, basis: "quote", slip: 0.01, receive: 960 } });
  const r = { holding: h, ladder: null, safeBuyDetail: safeBuyFrom(972.72, "quote", null) };
  const s = tokenSafeSell(r);
  assert.equal(s.basis, "quote");
  assert.equal(tokenSafeSellAmount(s), "All of it");
  assert.equal(tokenSafeSellLabel(s), LABELS.quoteBacked);
  assert.match(tokenNextStep(h, s), /all of it in one go \(backed by a live quote\)/);
});

test("token check: red-flag or unknown tokens keep 'don't count on selling'", () => {
  const h = holding({ verdict: "stuck", flags: [{ level: "red", code: "noroute" }] });
  const r = { holding: h, ladder: null, safeBuyDetail: safeBuyFrom(null, "estimate", null) };
  const s = tokenSafeSell(r);
  assert.equal(s.basis, "none");
  assert.equal(tokenSafeSellSummary(r).value, "None: don't count on selling");
});
