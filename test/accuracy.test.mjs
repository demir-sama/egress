/**
 * Accuracy fixes (Run 18): the two liquidity figures, the confidence split, the "estimate from pool size" label,
 * and the footer credits. The CBUCKS numbers below are the ones on the live /check/demo?amount=2000 page (13 Dec 2026).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeHolding, estimateExit, safetyOf } from "../lib/egress.js";
import { confidenceOf, safeBuy } from "../lib/prebuy.js";
import { nextStep } from "../lib/plain.js";
import { LABELS, priceQuoteLabel, safetyLabel } from "../lib/labels.js";

const NOW = Date.parse("2026-12-13T18:00:00Z");
const MINT = "DtcicPCKTKeAh7TDEzTym3hXeoHAoMiBdYJhMYxZpump";
const pool = (name, reserve, vol, addr) => ({ attributes: { address: addr, name, reserve_in_usd: String(reserve), volume_usd: { h24: String(vol) }, pool_created_at: "2026-10-06T18:29:54Z", base_token_price_usd: "0.0025" }, relationships: { dex: { data: { id: "pumpswap" } } } });
// CoinGecko's token-level total (94,216) and the main pool's own total (182,298) are different figures.
const POOLS = { data: [pool("CBUCKS / USDC", 182297.826, 49010.7, "PoolA"), pool("CBUCKS / CSR", 6.9693, 0.43, "PoolB"), pool("CBUCKS / SOL", 47.3418, 0, "PoolC")] };
const row = (o = {}) => ({ address: MINT, symbol: "CBUCKS", name: "Cartoon Money", token_type: "spl", value_usd: "1945.12", price_usd: "0.0025077", total_reserve_in_usd: "94216.1708", coingecko_coin_id: "cartoon-money", ...o });
const info = (o = {}) => ({ data: { attributes: { gt_verified: true, freeze_authority: "freeze" in o ? o.freeze : null, mint_authority: "mint" in o ? o.mint : null, is_honeypot: "unknown", holders: { distribution_percentage: { top_10: "37.07", "11_20": "7.6", "21_40": "7.8", rest: "47.4" }, last_updated: "2026-12-13" } } } });
const quote = { ok: true, outUsd: 1881.35, priceImpactPct: 0.038 };
const cbucks = (extra = {}, r = {}) => analyzeHolding(row(r), { info: info(extra.info), pools: POOLS, quote: "quote" in extra ? extra.quote : quote }, NOW);

// ---- 1. Two liquidity figures: different measurements, labelled as such ----
test("item 1: the token total and the pool total are different numbers, and the estimate math uses the token total", () => {
  const h = cbucks();
  assert.ok(Math.abs(h.reserve - 94216.1708) < 1e-6, "h.reserve is CoinGecko's token-level total_reserve_in_usd");
  assert.equal(h.pools[0].reserveUsd, 182297.826, "the table row is that pool's own reserve_in_usd");
  assert.notEqual(Math.round(h.reserve), Math.round(h.pools[0].reserveUsd));
  const model = estimateExit(h.value, h.reserve);
  assert.equal(h.est.model.slip, model.slip, "estimated pool impact is computed from the token total, never from one pool");
  assert.equal(h.est.sellableAt2, model.sellableAt2);
});

test("item 1: labels name which figure is which", () => {
  assert.notEqual(LABELS.tokenLiquidity, LABELS.poolTotal);
  assert.match(LABELS.tokenLiquidity, /all (its )?pools/i);
  assert.match(LABELS.poolTotal, /this pool/i);
  assert.match(LABELS.poolTableNote, /own total/i);
  assert.match(LABELS.poolTableNote, /CoinGecko/);
  assert.doesNotMatch(LABELS.tokenLiquidity + LABELS.poolTotal, /^Money in/i, "the vague 'Money in its trading pools' wording is gone");
});

test("item 1: the evidence rows use the token-total label and say the pool table is separate", () => {
  const ev = cbucks().evidence;
  const liq = ev.find((r) => r.id === "liquidity");
  assert.equal(liq.signal, LABELS.tokenLiquidity);
  assert.equal(liq.value, "$94,216");
  assert.match(liq.note, /not the sum of the pool table/i);
  const tier = ev.find((r) => r.id === "tier");
  assert.match(tier.value, /\$94,216 across all pools/);
  assert.equal(tier.threshold, "Listed, ≥ $1M in pools, ≥ $1M a day, 30+ days old", "the deep and widely traded rule is unchanged");
});

// ---- 2. Confidence: price quote and safety checks are separate ----
test("item 2: freeze and mint Unknown give Safety checks: Incomplete, not a blanket High", () => {
  const h = cbucks();
  assert.equal(h.locks.freeze, null); assert.equal(h.locks.mint, null);
  assert.equal(h.safety.status, "incomplete");
  assert.deepEqual(h.safety.missing, ["freeze authority", "mint authority"]);
  const c = confidenceOf({ roundTrip: { basis: "quote" }, priceSource: "token", safety: h.safety });
  assert.equal(c.price, "high");
  assert.equal(priceQuoteLabel(c), "Price quote: High");
  assert.equal(safetyLabel(c), "Safety checks: Incomplete");
});

test("item 2: known authorities give Safety checks: Complete; one unknown field is enough to be Incomplete", () => {
  assert.equal(cbucks({ info: { freeze: "no", mint: "no" } }).safety.status, "complete");
  const half = cbucks({ info: { freeze: "no", mint: null } });
  assert.equal(half.safety.status, "incomplete"); assert.deepEqual(half.safety.missing, ["mint authority"]);
  assert.equal(safetyLabel(confidenceOf({ roundTrip: { basis: "quote" }, priceSource: "token", safety: half.safety })), "Safety checks: Incomplete");
});

test("item 2: no token info at all is 'Not checked', and native SOL has no authorities to check", () => {
  assert.equal(safetyOf({ tokenType: "spl", locksChecked: false, locks: { freeze: null, mint: null }, holders: null }).status, "notChecked");
  assert.equal(safetyLabel({ safety: "notChecked" }), "Safety checks: Not checked");
  assert.equal(safetyOf({ tokenType: "native", locksChecked: true, locks: {}, holders: null }).status, "complete");
});

test("item 2: price confidence follows the quote only (pool price: medium, estimate: low, no round trip: none)", () => {
  const safety = { status: "complete", missing: [] };
  assert.equal(confidenceOf({ roundTrip: { basis: "quote" }, priceSource: "pool", safety }).price, "medium");
  assert.equal(confidenceOf({ roundTrip: { basis: "estimate" }, priceSource: "token", safety }).price, "low");
  assert.equal(confidenceOf({ roundTrip: null, priceSource: "token", safety }).price, "none");
  assert.equal(priceQuoteLabel({ price: "low" }), "Price quote: Low");
});

test("item 2: CoinGecko's honeypot 'unknown' is Missing, never a passing 'No'", () => {
  const hp = cbucks().evidence.find((r) => r.id === "honeypot");
  assert.equal(hp.result, "missing"); assert.equal(hp.value, "Unknown");
  assert.match(hp.note, /not counted as safe/i);
  assert.equal(cbucks().locks.honeypot, null);
  // a real "yes" still blocks, and a real "no" still passes
  const yes = analyzeHolding(row(), { info: { data: { attributes: { ...info().data.attributes, is_honeypot: "yes" } } }, pools: POOLS, quote }, NOW);
  assert.equal(yes.verdict, "stuck");
  const no = analyzeHolding(row(), { info: { data: { attributes: { ...info().data.attributes, is_honeypot: "no" } } }, pools: POOLS, quote }, NOW);
  assert.equal(no.evidence.find((r) => r.id === "honeypot").result, "pass");
});

// ---- 3. The easy-to-sell amount is an estimate from pool size ----
test("item 3: the easy-to-sell amount is labelled as an estimate from pool size", () => {
  assert.equal(LABELS.estimateFromPool, "Estimate from pool size");
  const h = cbucks();
  assert.equal(h.sellableBasis, "estimate");
  assert.ok(Math.abs(safeBuy(h) - 1922.78) < 0.01, "2% of the token total over 98% (Run 19: the token total is no longer halved)");
  assert.match(nextStep(h), /Sell up to \$1,922\.\d+ at a time \(estimate from pool size\)/);
});

test("item 3: when a live quote says the whole position sells under 2%, the basis is the quote, not the estimate", () => {
  const deep = analyzeHolding(row({ value_usd: "500", total_reserve_in_usd: "20000" }), { info: info({ freeze: "no", mint: "no" }), pools: POOLS, quote: { ok: true, outUsd: 495, priceImpactPct: 0.004 } }, NOW);
  assert.ok(deep.est.sellableAt2 >= deep.value);
  assert.equal(deep.sellableBasis, "quote");
});

// ---- 4. Footer ----
test("item 4: footer separates the credit line from the data credit, with one CoinGecko line plus GeckoTerminal", () => {
  assert.equal(LABELS.dataCredit, "Data by CoinGecko API");
  assert.equal(LABELS.geckoTerminalCredit, "On-chain data provided by GeckoTerminal");
  const src = readFileSync(new URL("../components/SiteChrome.js", import.meta.url), "utf8");
  assert.match(src, /Built by Demir/);
  assert.doesNotMatch(src, /Data provided by/, "no second CoinGecko line");
  assert.equal((src.match(/CoinGecko API/g) || []).length, 1, "one CoinGecko credit in the footer");
  assert.match(src, /LABELS\.geckoTerminalCredit|On-chain data provided by/);
});
