import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeHolding, THRESHOLDS } from "../lib/egress.js";
import { evidenceOf, verdictDriver } from "../lib/evidence.js";

const NOW = Date.parse("2026-12-13T00:00:00Z");
const MINT = "Mint1111111111111111111111111111111";
const pool = (o = {}) => ({ attributes: { address: "Pool111111111111111111111111111111", name: "TKN / SOL", reserve_in_usd: String(o.reserve ?? 3e6), volume_usd: { h24: String(o.vol ?? 2e6) }, pool_created_at: o.created ?? "2024-03-19T00:00:00Z", base_token_price_usd: String(o.price ?? 1) }, relationships: { base_token: { data: { id: "solana_" + MINT } }, dex: { data: { id: "meteora" } } } });
const info = (o = {}) => ({ data: { attributes: { gt_verified: o.verified ?? false, freeze_authority: o.freeze ?? "no", mint_authority: o.mint ?? "no", is_honeypot: o.honeypot ?? "no", holders: { distribution_percentage: { top_10: String(o.top10 ?? 65), "11_20": "5", "21_40": "5", rest: "25" }, last_updated: "2026-12-12" } } } });
const trades = (whales = 5, small = 80) => ({ data: [...Array(whales)].map((_, i) => ({ attributes: { tx_from_address: "W" + i, volume_in_usd: "1000", kind: "sell", block_timestamp: "2026-12-12T10:00:00Z" } })).concat([...Array(small)].map((_, i) => ({ attributes: { tx_from_address: "S" + i, volume_in_usd: "10", kind: "buy", block_timestamp: "2026-12-12T11:00:00Z" } }))) });
const row = (o = {}) => ({ address: MINT, symbol: "TKN", name: "Token", token_type: "spl", value_usd: String(o.value ?? 1000), price_usd: String(o.price ?? 1), total_reserve_in_usd: o.reserve === null ? null : String(o.reserve ?? 3e6), coingecko_coin_id: o.listed === false ? null : "tkn", ...o.extra });
const hold = (o = {}, x = {}) => analyzeHolding(row(o), { info: x.info === null ? null : info(x.info), pools: { data: [pool(x.pool)] }, crowd: trades(), crowdPool: { address: "Pool111111111111111111111111111111", name: "TKN / SOL" }, quote: x.quote === undefined ? { ok: true, outUsd: (o.value ?? 1000) * 0.995, priceImpactPct: 0.003 } : x.quote }, NOW);

test("deep, widely traded token: 65% top-10 and a busy-wallet crowd are context, not warnings (the JUP case)", () => {
  const h = hold();
  assert.equal(h.market.widely, true);
  assert.equal(h.flags.find((f) => f.code === "concentration").level, "info");
  assert.equal(h.flags.find((f) => f.code === "crowd-party").level, "info");
  assert.equal(h.verdict, "walk");
});

test("real risk is not hidden: 90%+ concentration, unlisted, thin volume or a young pool still warn", () => {
  assert.equal(hold({}, { info: { top10: 95 } }).flags.find((f) => f.code === "concentration").level, "amber");
  assert.equal(hold({ listed: false }).market.widely, false);
  assert.equal(hold({ listed: false }).verdict, "squeeze");
  assert.equal(hold({}, { pool: { vol: 2e5 } }).verdict, "squeeze");
  assert.equal(hold({}, { pool: { created: "2026-11-30T00:00:00Z" } }).market.widely, false);
  assert.equal(hold({}, { info: { mint: "yes" } }).flags.find((f) => f.code === "mint").level, "amber", "mint authority still warns below $5M");
});

test("reference price uncertain when token and pool prices disagree by more than the threshold (the Stimmy case)", () => {
  const h = hold({ price: 1 }, { pool: { price: 0.5 } });
  assert.equal(h.refPrice.used, "token"); assert.equal(h.refPrice.poolPrice, 0.5);
  assert.ok(h.refPrice.gap > THRESHOLDS.refPriceGap && h.refPrice.uncertain);
  assert.equal(h.verdict, "squeeze", "an uncertain reference can't be Open");
  const ev = h.evidence.find((r) => r.id === "refprice");
  assert.equal(ev.result, "amber"); assert.match(ev.note, /Reference price uncertain/);
  assert.equal(hold({ price: 1 }, { pool: { price: 0.9 } }).refPrice.uncertain, false, "11% gap is within the threshold");
});

test("reference price uncertain when a live quote pays under half while the pool model says under 10%", () => {
  const h = hold({}, { quote: { ok: true, outUsd: 14, priceImpactPct: 1 } });
  assert.equal(h.refPrice.uncertain, true);
  assert.equal(h.verdict, "stuck", "the shortfall still jams the door");
});

test("reference price uncertain when a real buy pays far less per token than the reference", () => {
  const r = analyzeHolding(row({ price: 1 }), { info: info(), pools: { data: [pool({ price: 1 })] }, crowd: trades(), quote: { ok: true, outUsd: 995 }, impliedPrice: 0.03 }, NOW);
  assert.equal(r.refPrice.uncertain, true); assert.match(r.refPrice.why, /buy quote implies/);
  assert.notEqual(r.verdict, "walk");
  const ok = analyzeHolding(row({ price: 1 }), { info: info(), pools: { data: [pool({ price: 1 })] }, crowd: trades(), quote: { ok: true, outUsd: 995 }, impliedPrice: 1.05 }, NOW);
  assert.equal(ok.refPrice.uncertain, false, "paying a bit more than the reference is ordinary buy cost");
});

test("thin liquidity blocks the exit but is never called malicious", () => {
  const h = hold({ reserve: 500 }, { pool: { reserve: 500, vol: 100 } });
  const r = h.evidence.find((x) => x.id === "liquidity");
  assert.equal(r.result, "red"); assert.match(r.note, /not the same as malicious/);
  assert.match(h.flags.find((f) => f.code === "thin").text, /not a sign of fraud/);
  for (const x of h.evidence) assert.doesNotMatch(x.note + x.value, /is malicious|is a scam|is fraud/i);
});

test("missing data is shown as missing, never as a pass", () => {
  const h = hold({ reserve: null }, { info: null, quote: null });
  const by = Object.fromEntries(h.evidence.map((r) => [r.id, r]));
  for (const id of ["honeypot", "freeze", "mint", "concentration", "liquidity", "route"]) { assert.equal(by[id].result, "missing", id); assert.match(by[id].note, /not counted as safe/); }
  assert.equal(h.verdict, "unknown");
});

test("every row carries value, threshold, source and result; exactly one row decides the verdict", () => {
  for (const h of [hold(), hold({ listed: false }), hold({ reserve: 500 }, { pool: { reserve: 500 } }), hold({}, { quote: { ok: false, reason: "no_route" } })]) {
    for (const r of h.evidence) for (const k of ["signal", "value", "threshold", "source", "result"]) assert.ok(r[k], k + " on " + r.id);
    assert.equal(h.evidence.filter((r) => r.drives).length, 1, verdictDriver(h));
  }
  assert.equal(hold({}, { quote: { ok: false, reason: "no_route" } }).evidence.find((r) => r.drives).id, "route");
});

test("sources are named: Jupiter for the quote and route, CoinGecko for the rest", () => {
  const ev = hold().evidence;
  assert.match(ev.find((r) => r.id === "cost").source, /Jupiter/);
  assert.equal(ev.find((r) => r.id === "route").source, "Jupiter");
  for (const id of ["liquidity", "freeze", "concentration", "crowd", "young"]) assert.match(ev.find((r) => r.id === id).source, /CoinGecko/);
  assert.match(ev.find((r) => r.id === "crowd").link.href, /^https:\/\/solscan\.io\/account\//);
});

test("one engine: checkToken delegates to the pre-buy engine", () => {
  const src = readFileSync(new URL("../lib/coingecko.js", import.meta.url), "utf8");
  assert.match(src, /export async function checkToken[\s\S]{0,200}tokenCheck\(mint, usd\)/);
  assert.doesNotMatch(src, /legacyCheckToken/);
});

test("deciding row: reference-price uncertainty comes before concentration, and the reason says so", () => {
  const h = hold({ listed: false, price: 1 }, { info: { top10: 94 }, pool: { price: 0.4 } });
  assert.equal(h.verdict, "squeeze");
  assert.equal(verdictDriver(h), "refprice");
  assert.equal(h.evidence.find((r) => r.drives).id, "refprice");
  assert.match(h.reason, /Reference price uncertain/);
});

test("uncertain reference: no confident dollar shortfall in the evidence", () => {
  const h = hold({ price: 1 }, { pool: { price: 0.4 } });
  const cost = h.evidence.find((r) => r.id === "cost");
  assert.match(cost.value, /^Uncertain/); assert.doesNotMatch(cost.value, /^\d|· \$\d+(\.\d+)? \(/);
  assert.equal(h.measures.uncertain, true);
});
