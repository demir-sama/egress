import test from "node:test";
import assert from "node:assert/strict";
import { modelRoundTrip, quotedRoundTrip, prebuyLight, prebuyReasons, roundTripLine, safeBuy, parseAmount, cleanQuery, rankSearch, PREBUY } from "../lib/prebuy.js";
import { analyzeHolding, estimateExit } from "../lib/egress.js";
import { actionGet } from "../lib/action-meta.js";

const row = (reserve, value = 500) => ({ address: "Tok1111111111111111111111111111111111111111", token_type: "spl", symbol: "TOK", name: "Token", price_usd: "1", value_usd: String(value), balance: String(value), total_reserve_in_usd: String(reserve), coingecko_coin_id: "tok" });

test("model round trip: buy then sell into the same pools, both moves cost", () => {
  const rt = modelRoundTrip(2000, 92729.32); // the demo token's recorded CoinGecko token total, used as the pool side
  assert.equal(rt.basis, "estimate");
  const T = 92729.32;
  assert.ok(Math.abs(rt.buyCost - 2000 / (T + 2000)) < 1e-12);
  const hold = 2000 * (1 - rt.buyCost);
  assert.ok(Math.abs(rt.getBack - hold * (1 - estimateExit(hold, 92729.32).slip)) < 1e-9);
  assert.ok(rt.lostPct > 0.03 && rt.lostPct < 0.05, String(rt.lostPct));
  assert.ok(Math.abs(rt.put - rt.getBack - rt.lost) < 1e-9);
});

test("model round trip: deep pools lose almost nothing; no pools lose everything", () => {
  assert.ok(modelRoundTrip(500, 1e9).lostPct < 0.00001);
  const none = modelRoundTrip(500, 0);
  assert.equal(none.getBack, 0); assert.equal(none.lostPct, 1);
  assert.equal(modelRoundTrip(0, 1e6), null);
});

test("quoted round trip uses the two Jupiter numbers as they are", () => {
  const rt = quotedRoundTrip(500, 480, 430);
  assert.equal(rt.basis, "quote"); assert.equal(rt.getBack, 430);
  assert.ok(Math.abs(rt.lostPct - 0.14) < 1e-12);
  assert.ok(Math.abs(rt.buyCost - 0.04) < 1e-12);
});

test("headline wording matches the brief's example", () => {
  assert.equal(roundTripLine(quotedRoundTrip(500, 480, 430)), "Put in $500, and if you sold today you'd get back about $430. That's 14.0% gone just getting in and out.");
});

test("lights: green when cheap and clean, amber over 2% or a warning red over 10% or a red flag, grey when unknown", () => {
  const deep = analyzeHolding(row(1e8), {});
  assert.equal(prebuyLight(deep, modelRoundTrip(500, 1e8), null), "green");
  assert.equal(prebuyLight(deep, modelRoundTrip(500, 1e8), { volChange: -0.6 }), "green"); // trend is a reason, not a colour
  assert.equal(prebuyLight(deep, quotedRoundTrip(500, 490, 480), null), "amber");
  assert.equal(prebuyLight(deep, quotedRoundTrip(500, 450, 400), null), "red");
  const thin = analyzeHolding(row(500), {});
  assert.equal(prebuyLight(thin, modelRoundTrip(500, 500), null), "red");
  const unknown = analyzeHolding({ ...row(0), total_reserve_in_usd: null }, {});
  assert.equal(prebuyLight(unknown, modelRoundTrip(500, 0), null), "grey");
  assert.equal(prebuyLight(null, null, null), "grey");
});

test("reasons are plain, capped at four, and mention a narrowing door", () => {
  const h = analyzeHolding(row(50000), {});
  const r = prebuyReasons(h, modelRoundTrip(5000, 50000), { volChange: -0.42 });
  assert.ok(r.length >= 2 && r.length <= 4);
  assert.ok(r.some((x) => /pay twice/.test(x)));
  assert.ok(r.some((x) => /fell 42%/.test(x)));
  assert.match(prebuyReasons(null, null, null)[0], /no price/);
});

test("safe buy reuses the exit engine's under-2% size; none when a red flag jams it", () => {
  const h = analyzeHolding(row(1e6), {});
  assert.equal(safeBuy(h), h.est.sellableAt2);
  assert.equal(safeBuy(analyzeHolding(row(500), {})), null);
});

test("inputs: amounts and token text are validated", () => {
  assert.equal(parseAmount("$2,000"), 2000); assert.equal(parseAmount("0.5"), null); assert.equal(parseAmount("2e7"), null); assert.equal(parseAmount("abc"), null);
  assert.equal(cleanQuery(" $BONK "), "BONK"); assert.equal(cleanQuery("<script>"), null); assert.equal(cleanQuery(""), null);
  assert.equal(cleanQuery("x".repeat(100)).length, 64);
});

test("search ranking: exact symbol first, then listed on CoinGecko, then trading volume; a spoof pool's huge reserve doesn't win", () => {
  const body = {
    data: [
      { attributes: { reserve_in_usd: "357000000", volume_usd: { h24: "3" } }, relationships: { base_token: { data: { id: "solana_FAKE" } }, quote_token: { data: { id: "solana_SOL" } } } },
      { attributes: { reserve_in_usd: "900000", volume_usd: { h24: "250000" } }, relationships: { base_token: { data: { id: "solana_REAL" } }, quote_token: { data: { id: "solana_SOL" } } } },
      { attributes: { reserve_in_usd: "5000000" }, relationships: { base_token: { data: { id: "solana_BONK2" } }, quote_token: { data: { id: "solana_SOL" } } } },
    ],
    included: [
      { id: "solana_FAKE", attributes: { address: "FAKE", symbol: "BONK", name: "Bonk" } },
      { id: "solana_REAL", attributes: { address: "REAL", symbol: "Bonk", name: "Bonk", coingecko_coin_id: "bonk" } },
      { id: "solana_BONK2", attributes: { address: "BONK2", symbol: "BONK2.0", name: "Bonk 2.0" } },
      { id: "solana_SOL", attributes: { address: "SOL", symbol: "SOL", name: "Wrapped SOL" } },
    ],
  };
  const r = rankSearch(body, "bonk");
  assert.deepEqual(r.map((x) => x.mint), ["REAL", "FAKE", "BONK2"]);
  assert.equal(rankSearch(body, "nothing-here").length, 0);
});

test("Blink: 'Check before you buy' comes first, is read-only, and has a token-specific version", () => {
  const a = actionGet(new URLSearchParams());
  assert.equal(a.links.actions[0].label, "Check before you buy");
  assert.match(a.links.actions[0].href, /\?buy=\{token\}&usd=\{usd\}$/);
  new RegExp(a.links.actions[0].parameters[0].pattern); // valid without the u flag, as Blink clients use it
  const b = actionGet(new URLSearchParams("buy=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"));
  assert.equal(b.title, "Check before you buy");
  for (const l of b.links.actions) { assert.equal(l.type, "post"); assert.match(l.href, /^\/api\/actions\/exit-check\?buy=/); }
  assert.equal(PREBUY.amberMaxLoss, 0.1);
});
