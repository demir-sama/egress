import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseMintAccount, mergeAuthorities, needsChainRead, TOKEN_PROGRAMS } from "../lib/mint-authority.js";
import { safetyOf } from "../lib/egress.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/mint-accounts.json", import.meta.url), "utf8"));
const acc = (sym) => fx.accounts.find((a) => a.symbol === sym);

test("parses real mint accounts for both token programs (fixtures from Solana mainnet)", () => {
  for (const a of fx.accounts) {
    const m = parseMintAccount(a.data, a.owner);
    assert.ok(m, a.symbol);
    assert.equal(m.program, a.expect.program, a.symbol);
    assert.equal(m.mintAuthority, a.expect.mintAuthority, a.symbol + " mint authority");
    assert.equal(m.freezeAuthority, a.expect.freezeAuthority, a.symbol + " freeze authority");
    assert.equal(m.decimals, a.expect.decimals, a.symbol + " decimals");
  }
  assert.equal(TOKEN_PROGRAMS[acc("CBUCKS").owner], "token-2022");
  assert.equal(TOKEN_PROGRAMS[acc("BONK").owner], "spl-token");
});

test("rejects accounts that aren't token mints", () => {
  assert.equal(parseMintAccount(acc("BONK").data, "11111111111111111111111111111111"), null);
  assert.equal(parseMintAccount(btoa("short"), acc("BONK").owner), null);
  assert.equal(parseMintAccount(null, acc("BONK").owner), null);
});

const cgInfo = (over = {}) => ({ data: { attributes: { freeze_authority: null, mint_authority: null, holders: { distribution_percentage: { top_10: "30" } }, ...over } } });

test("fills only what CoinGecko left null, labelled as on-chain", () => {
  const chain = parseMintAccount(acc("CBUCKS").data, acc("CBUCKS").owner);
  const out = mergeAuthorities(cgInfo(), chain).data.attributes;
  assert.equal(out.freeze_authority, "no");
  assert.equal(out.mint_authority, "no");
  assert.deepEqual(out.authority_source, { freeze: "solana", mint: "solana" });
  assert.equal(out.token_program, "token-2022");
  // never overwrites a CoinGecko value
  const usdc = parseMintAccount(acc("USDC").data, acc("USDC").owner);
  const kept = mergeAuthorities(cgInfo({ freeze_authority: "no" }), usdc).data.attributes;
  assert.equal(kept.freeze_authority, "no");
  assert.equal(kept.mint_authority, "yes");
  assert.deepEqual(kept.authority_source, { mint: "solana" });
});

test("a failed chain read leaves the fields missing: never counted as safe", () => {
  const info = cgInfo();
  assert.equal(mergeAuthorities(info, null), info);
  assert.deepEqual(needsChainRead({ a: info, b: cgInfo({ freeze_authority: "no", mint_authority: "no" }), c: null }), ["a"]);
  const s = safetyOf({ locksChecked: true, locks: { freeze: null, mint: null }, holders: { top10: 30 } });
  assert.equal(s.status, "incomplete");
});

test("Safety checks: Complete still needs freeze, mint and holders all present", () => {
  assert.equal(safetyOf({ locksChecked: true, locks: { freeze: false, mint: false }, holders: { top10: 30 } }).status, "complete");
  assert.equal(safetyOf({ locksChecked: true, locks: { freeze: false, mint: false }, holders: null }).status, "incomplete");
});
