import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { actionGet, ACTION_HEADERS, splitAmount } from "../lib/action-meta.js";

import { summarizeTrend } from "../lib/trend.js";
import { isSolName } from "../lib/sns.js";

test("Action GET: spec fields, and every button is read-only (post or external-link, never a transaction)", () => {
  for (const q of [new URLSearchParams(), new URLSearchParams("mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN")]) {
    const a = actionGet(q);
    assert.equal(a.type, "action");
    for (const k of ["icon", "title", "description", "label"]) assert.ok(typeof a[k] === "string" && a[k].length > 0, k);
    assert.match(a.icon, /^https:\/\//);
    assert.ok(a.links.actions.length >= 1);
    for (const l of a.links.actions) { assert.ok(["post", "external-link"].includes(l.type), l.type); assert.match(l.href, /^\/api\/actions\/exit-check\?/); }
  }
});

test("Action GET: parameters match their {placeholders}", () => {
  for (const l of actionGet(new URLSearchParams()).links.actions) {
    const names = [...l.href.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual((l.parameters || []).map((p) => p.name).sort(), names);
  }
});

test("Action GET: no button has two inputs (Blink clients that draw a form hide every other button)", () => {
  for (const q of [new URLSearchParams(), new URLSearchParams("mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"), new URLSearchParams("buy=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263")]) {
    const acts = actionGet(q).links.actions;
    for (const l of acts) assert.ok((l.parameters || []).length <= 1, l.label);
    for (const l of acts) for (const p of l.parameters || []) if (p.pattern) new RegExp(p.pattern);
  }
  assert.equal(actionGet(new URLSearchParams()).links.actions.length, 5);
});

test("One-box Blink input: 'BONK 1000', 'BONK $1,000', a bare name, an address with an amount", () => {
  assert.deepEqual(splitAmount("BONK 1000"), { text: "BONK", amount: "1000" });
  assert.deepEqual(splitAmount("  Jupiter  $1,000.50 "), { text: "Jupiter", amount: "1,000.50" });
  assert.deepEqual(splitAmount("BONK"), { text: "BONK", amount: null });
  assert.deepEqual(splitAmount("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN 500"), { text: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", amount: "500" });
  const mp = actionGet(new URLSearchParams()).links.actions[3].parameters[0].pattern;
  assert.ok(new RegExp(mp).test("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN 500"));
  assert.ok(new RegExp(mp).test("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"));
  assert.ok(!new RegExp(mp).test("BONK"));
});

test("Action headers: CORS and version headers from the spec", () => {
  assert.equal(ACTION_HEADERS["Access-Control-Allow-Origin"], "*");
  assert.match(ACTION_HEADERS["Access-Control-Allow-Methods"], /OPTIONS/);
  assert.ok(ACTION_HEADERS["X-Action-Version"]);
  assert.match(ACTION_HEADERS["X-Blockchain-Ids"], /^solana:/);
});

test("Actions code never builds a transaction or asks for a signature", () => {
  const src = readFileSync(new URL("../lib/actions.js", import.meta.url), "utf8") + readFileSync(new URL("../lib/action-meta.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /type: "transaction"|transaction:|signMessage|type: "message"/);
});

test("summarizeTrend: drops today, compares the last 7 full days with the 7 before", () => {
  const day = 86400;
  // newest first: today (ignored), 7 days at $50, 7 days at $100
  const list = [[15 * day, 1, 1, 1, 9, 999999]];
  for (let i = 0; i < 7; i++) list.push([(14 - i) * day, 1, 1, 1, 2, 50]);
  for (let i = 0; i < 7; i++) list.push([(7 - i) * day, 1, 1, 1, 4, 100]);
  const t = summarizeTrend(list);
  assert.equal(t.lastVol, 50); assert.equal(t.prevVol, 100);
  assert.equal(t.volChange, -0.5);
  assert.equal(t.days.length, 14); assert.equal(t.days[0].vol, 100);
  assert.equal(t.priceChange, -0.5);
  assert.equal(summarizeTrend(list.slice(0, 5)), null);
});

test(".sol names are recognised, addresses are not", () => {
  assert.ok(isSolName("bonfida.sol")); assert.ok(isSolName(" Toly.SOL "));
  assert.ok(!isSolName("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN")); assert.ok(!isSolName("a.sol.evil"));
});
