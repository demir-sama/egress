import { test } from "node:test";
import assert from "node:assert/strict";
import { holderSplitFromChain, mergeHolders, needsHolderRead } from "../lib/holders-onchain.js";
import { safetyOf } from "../lib/egress.js";

const acc = (...xs) => xs.map((a) => ({ amount: String(a) }));

test("top 10 and next 10 shares from the 20 largest accounts and supply", () => {
  const largest = acc(...Array.from({ length: 20 }, (_, i) => (i < 10 ? 50 : 10)));
  const s = holderSplitFromChain(largest, "1000");
  assert.equal(s.top_10, 50);
  assert.equal(s["11_20"], 10);
  assert.equal(s["21_40"], 0, "accounts 21-40 aren't returned, folded into the rest");
  assert.equal(s.rest, 40);
  assert.equal(s.accounts, 20);
});

test("big raw amounts don't lose precision (BigInt maths)", () => {
  const s = holderSplitFromChain(acc("90000000000000000000", "10000000000000000000"), "100000000000000000000");
  assert.equal(s.top_10, 100);
});

test("bad or empty reads stay missing, never counted as safe", () => {
  assert.equal(holderSplitFromChain([], "1000"), null);
  assert.equal(holderSplitFromChain(acc(10), "0"), null);
  assert.equal(holderSplitFromChain(acc(2000), "1000"), null, "more than the supply is inconsistent");
  const info = { data: { attributes: { holders: null } } };
  assert.equal(mergeHolders(info, null, "t"), info);
  assert.equal(safetyOf({ locksChecked: true, locks: { freeze: false, mint: false }, holders: null }).status, "incomplete");
});

test("fills only a missing CoinGecko split, labelled Solana on-chain", () => {
  const info = { data: { attributes: { holders: { distribution_percentage: null } } } };
  assert.deepEqual(needsHolderRead({ a: info, b: { data: { attributes: { holders: { distribution_percentage: { top_10: "20" } } } } } }), ["a"]);
  const m = mergeHolders(info, holderSplitFromChain(acc(300, 100), "1000"), "2026-12-13T21:00:00Z").data.attributes.holders;
  assert.equal(m.source, "solana");
  assert.equal(m.distribution_percentage.top_10, 40);
  const cg = { data: { attributes: { holders: { distribution_percentage: { top_10: "20" } } } } };
  assert.equal(mergeHolders(cg, holderSplitFromChain(acc(900), "1000"), "t"), cg, "never overwrites CoinGecko");
});
