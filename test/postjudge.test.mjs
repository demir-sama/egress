import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("disputed reference price: the comparison box no longer calls it the price on screen or shows a % loss against it", () => {
  const src = read("components/PreBuy.js");
  assert.match(src, /const disputed = Boolean\(r\.holding\?\.refPrice\?\.uncertain\)/);
  const start = src.indexOf("disputed && (");
  const end = src.indexOf("!disputed && (");
  assert.ok(start > 0 && end > start, "a disputed branch exists before the normal branch");
  const branch = src.slice(start, end);
  assert.match(branch, /CoinGecko's price looks wrong for this token, so we don't compare against it\./);
  assert.doesNotMatch(branch, /pb-vs-k">On screen/);
  assert.doesNotMatch(branch, /less than the price on screen/);
  assert.match(branch, /Real exit/, "the real exit amount is still shown");
});

test("undisputed tokens keep the original comparison box (CBUCKS, JUP, BONK)", () => {
  const src = read("components/PreBuy.js");
  const normal = src.slice(src.indexOf("!disputed && ("));
  assert.match(normal, /pb-vs-k">On screen/);
  assert.match(normal, /less than the price on screen says/);
  assert.match(normal, /The real exit matches the price on screen/);
});

test("demo token page shows the token symbol, not the word demo", () => {
  const src = read("app/check/[token]/page.js");
  assert.match(src, /token=\{res\.r \? res\.r\.symbol : res\.q\}/);
  assert.doesNotMatch(src, /token\.toLowerCase\(\) !== "demo"/);
});

test("wallet summary uses the Price quote label instead of Confidence", () => {
  const src = read("components/ExitGap.js");
  assert.match(src, />Price quote: \{CONF\[g\.confidence\]\}</);
  assert.doesNotMatch(src, /Confidence: \{/);
  assert.match(src, /Live Jupiter quotes back/, "the explanation stays");
});

test("disputed reference price hides sell simulator, safe sell, value and shortfall figures", () => {
  const src = read("components/PreBuy.js");
  assert.match(src, /!disputed && <Ladder/);
  assert.match(src, /Price data conflicts, so other sizes can't be estimated\./);
  assert.match(src, /disputed \? null : tokenSafeSell/);
  const card = read("components/HoldingCard.js");
  assert.match(card, /disputed = false/);
  assert.match(card, /!disputed && <span className="val">/);
  assert.match(card, /Price data conflicts, so other sizes can't be estimated\./);
});

test("disputed price: Why?, proof evidence and top summary hide sell size, pool estimate and every shortfall %", () => {
  const pb = read("components/PreBuy.js");
  assert.match(pb, /!disputed && <span className="dd-sub">\{pct\(Math\.max\(0, rt\.lostPct\)\)\}/);
  assert.match(pb, /Price data conflicts, so other sizes can't be estimated\./);
  const card = read("components/HoldingCard.js");
  assert.match(card, /!disputed && \(tokenSafe/);
  assert.match(card, /!disputed && <QuoteCompare/);
  assert.match(card, /!disputed && <div><dt>Estimated pool impact/);
  assert.match(card, /rows\.filter\(\(r\) => r\.id !== "cost"/);
  const ev = read("lib/evidence.js");
  assert.doesNotMatch(ev, /Against the reference used it would be/);
  assert.match(ev, /Price data conflicts, so other sizes can't be estimated\./);
});
