/**
 * Run 19: CoinGecko's token-level total_reserve_in_usd counts the token's own side of its pools (not both sides), and a pool's
 * reserve_in_usd counts both sides. So the pool-size model uses the token total as the pool side T directly (no halving),
 * and halves a pool-level reserve_in_usd wherever one is used as a depth figure.
 * Evidence: test/fixtures/reserve-evidence.json (14 real Solana tokens with under 100 pools, 13 Dec 2026).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeHolding, estimateExit, THRESHOLDS } from "../lib/egress.js";
import { modelRoundTrip, safeBuy } from "../lib/prebuy.js";
import { rungRow, scenarioRows } from "../lib/ladder.js";

const ev = JSON.parse(readFileSync(new URL("./fixtures/reserve-evidence.json", import.meta.url), "utf8")).tokens;

test("evidence: a pool's reserve_in_usd is both sides (it equals base + quote liquidity, summed per token)", () => {
  for (const t of ev) {
    const r = t.sumPoolReserveInUsd / t.sumPoolCompositionUsd;
    assert.ok(Math.abs(r - 1) < 0.01, t.symbol + " reserve/composition " + r);
  }
});

test("evidence: the token total equals the token's own side of its pools (within 5%) for 12 of 14 tokens, and never exceeds it by more than 4%", () => {
  const close = ev.filter((t) => Math.abs(t.totalReserveInUsd / t.sumTokenSideUsd - 1) <= 0.05);
  assert.ok(close.length >= 12, "close: " + close.length);
  for (const t of ev) assert.ok(t.totalReserveInUsd <= t.sumTokenSideUsd * 1.04, t.symbol + " total above token side");
  // the two exceptions are lower than the token-side sum (Stimmy, GEOD), never higher
  const off = ev.filter((t) => !close.includes(t)).map((t) => t.symbol).sort();
  assert.deepEqual(off, ["GEOD(SOL)", "Stimmy"]);
});

test("evidence: the token total is about half of the sum of pool reserves for typical two-sided tokens, so halving it again would count the token side twice", () => {
  const cb = ev.find((t) => t.symbol === "CBUCKS");
  assert.ok(Math.abs(cb.totalReserveInUsd / cb.sumPoolReserveInUsd - 0.5) < 0.05);
  assert.ok(Math.abs(cb.totalReserveInUsd / cb.sumTokenSideUsd - 1) < 0.01);
});

test("estimateExit takes the token side as the pool side T: slip = V / (T + V), safer sell amount = 2% T / 98%", () => {
  const T = 94_000, V = 2000;
  const e = estimateExit(V, T);
  assert.ok(Math.abs(e.slip - V / (T + V)) < 1e-12);
  assert.ok(Math.abs(e.sellableAt2 - (0.02 * T) / 0.98) < 1e-9);
  assert.equal(estimateExit(V, 0).slip, 1);
});

test("analyzeHolding feeds the token total to the model without halving it (CBUCKS)", () => {
  const row = { address: "M", symbol: "CBUCKS", token_type: "spl", value_usd: "1945.12", price_usd: "0.0025", total_reserve_in_usd: "93818.9", coingecko_coin_id: "cb" };
  const h = analyzeHolding(row, {}, Date.now());
  assert.ok(Math.abs(h.est.model.slip - 1945.12 / (93818.9 + 1945.12)) < 1e-9);
  assert.ok(Math.abs(h.est.sellableAt2 - (0.02 * 93818.9) / 0.98) < 1e-6);
  assert.ok(h.est.sellableAt2 > 1900 && h.est.sellableAt2 < 1950, "about $1,914, up from about $957");
  assert.equal(h.reserve, 93818.9, "the stored liquidity figure is still the CoinGecko total");
});

test("round-trip model: buy and sell both use the token total as the side", () => {
  const rt = modelRoundTrip(2000, 93818.9);
  assert.ok(Math.abs(rt.buyCost - 2000 / (93818.9 + 2000)) < 1e-12);
  assert.ok(Math.abs(rt.sellCost - rt.hold / (93818.9 + rt.hold)) < 1e-9);
  assert.equal(rt.basis, "estimate");
});

test("sell simulator estimate rows and 'pool fell' scenarios use the token total as the side", () => {
  const row = rungRow(1000, null, 93818.9, true);
  assert.ok(Math.abs(row.estimatedPoolImpact - 1000 / (93818.9 + 1000)) < 1e-12);
  const sc = scenarioRows([1000], 93818.9).find((s) => s.key === "l50");
  assert.ok(Math.abs(sc.points[0].efficiency - (1 - 1000 / (93818.9 * 0.5 + 1000))) < 1e-12);
});

test("verdict thresholds are unchanged", () => {
  assert.equal(THRESHOLDS.walkMaxSlip, 0.02);
  assert.equal(THRESHOLDS.squeezeMaxSlip, 0.10);
  assert.equal(THRESHOLDS.minLiquidityUsd, 1000);
  assert.equal(THRESHOLDS.establishedReserveUsd, 5e6);
  assert.equal(THRESHOLDS.widelyReserveUsd, 1e6);
  assert.equal(THRESHOLDS.widelyVolumeUsd, 1e6);
  assert.equal(THRESHOLDS.widelyMinAgeDays, 30);
});
