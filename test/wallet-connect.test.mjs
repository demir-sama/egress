import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pickProvider, readPublicKey, mapConnectError, connectWallet, isMobileUA, deepLinks, INSTALL_LINKS } from "../lib/wallet-connect.js";

const PK = "9rSGNdVZTyHMJNRccbJqQrJedpdhTbaTf2j7dQ8FzAwF";
const prov = (extra = {}) => ({ connect: async () => ({ publicKey: { toString: () => PK } }), ...extra });

test("pickProvider: Phantom, then Solflare, then Backpack, then window.solana", () => {
  const ph = prov({ isPhantom: true }), sf = prov(), bp = prov(), gen = prov();
  assert.equal(pickProvider({ phantom: { solana: ph }, solflare: sf, backpack: { solana: bp }, solana: gen }).name, "Phantom");
  assert.equal(pickProvider({ solflare: sf, backpack: { solana: bp }, solana: gen }).name, "Solflare");
  assert.equal(pickProvider({ backpack: { solana: bp }, solana: gen }).provider, bp);
  assert.equal(pickProvider({ backpack: bp, solana: gen }).provider, bp, "window.backpack itself when it has no .solana");
  assert.equal(pickProvider({ solana: prov({ isPhantom: true }) }).name, "Phantom");
  assert.equal(pickProvider({ solana: prov({ isSolflare: true }) }).name, "Solflare");
  assert.equal(pickProvider({ solana: gen }).name, "your wallet");
});
test("pickProvider: nothing usable gives null; objects without connect() are skipped", () => {
  assert.equal(pickProvider({}), null);
  assert.equal(pickProvider(undefined), null);
  const sf = prov();
  assert.equal(pickProvider({ phantom: { solana: {} }, solflare: sf }).provider, sf);
});
test("readPublicKey: from the result, from the provider, or a base58 helper", () => {
  assert.equal(readPublicKey({ publicKey: { toString: () => PK } }, {}), PK);
  assert.equal(readPublicKey(undefined, { publicKey: { toString: () => PK } }), PK, "wallets that set it on the object");
  assert.equal(readPublicKey({}, { publicKey: { toBase58: () => PK } }), PK);
  assert.equal(readPublicKey(undefined, {}), "");
});
test("mapConnectError: rejected vs everything else", () => {
  for (const e of [{ code: 4001 }, { message: "User rejected the request." }, { error: { code: 4001 } }, new Error("User rejected the request")]) {
    assert.deepEqual(mapConnectError(e, "Phantom"), { kind: "rejected", text: "Connection cancelled" });
  }
  assert.deepEqual(mapConnectError(new Error("boom"), "Solflare"), { kind: "failed", text: "Couldn't connect to Solflare, try again or paste your address" });
  assert.match(mapConnectError(null, undefined).text, /your wallet/);
});
test("connectWallet: success, already connected, key only on the object", async () => {
  const ok = await connectWallet({ phantom: { solana: prov({ isPhantom: true }) } });
  assert.deepEqual(ok, { ok: true, address: PK, name: "Phantom" });
  let calls = 0;
  const already = await connectWallet({ solflare: { isConnected: true, publicKey: { toString: () => PK }, connect: async () => { calls++; } } });
  assert.equal(already.ok, true); assert.equal(already.address, PK); assert.equal(calls, 0, "no second prompt");
  const onObj = await connectWallet({ backpack: { solana: { publicKey: { toString: () => PK }, connect: async () => undefined } } });
  assert.deepEqual(onObj, { ok: true, address: PK, name: "Backpack" });
});
test("connectWallet: no wallet, rejected, and other failures (logged)", async () => {
  assert.deepEqual(await connectWallet({}), { ok: false, kind: "none" });
  const rej = await connectWallet({ solflare: { connect: async () => { throw Object.assign(new Error("User rejected the request."), { code: 4001 }); } } });
  assert.deepEqual(rej, { ok: false, kind: "rejected", text: "Connection cancelled", name: "Solflare" });
  const logged = [];
  const bad = await connectWallet({ phantom: { solana: { isPhantom: true, connect: async () => { throw new Error("popup blocked"); } } } }, (...a) => logged.push(a));
  assert.equal(bad.kind, "failed"); assert.equal(bad.text, "Couldn't connect to Phantom, try again or paste your address");
  assert.equal(logged.length, 1, "the real error goes to the console");
  const empty = await connectWallet({ solana: { connect: async () => ({}) } }, () => {});
  assert.equal(empty.kind, "failed");
});
test("connect is read-only: only connect() is called, never a signing method", async () => {
  const spy = []; const p = { isPhantom: true, connect: async () => (spy.push("connect"), { publicKey: PK }) };
  for (const m of ["signMessage", "signTransaction", "signAllTransactions", "signAndSendTransaction"]) p[m] = () => { spy.push(m); throw new Error(m); };
  const r = await connectWallet({ phantom: { solana: p } });
  assert.equal(r.ok, true); assert.deepEqual(spy, ["connect"]);
  for (const f of ["../lib/wallet-connect.js", "../app/page.js"]) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), "utf8"), /sign(Message|Transaction|AllTransactions|AndSendTransaction)/);
});
test("mobile detection and deep links", () => {
  assert.equal(isMobileUA("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Mobile/15E148"), true);
  assert.equal(isMobileUA("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120 Mobile Safari"), true);
  assert.equal(isMobileUA("Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36"), false);
  const [ph, sf] = deepLinks("https://egress-exit.vercel.app/?demo=1", "https://egress-exit.vercel.app");
  assert.equal(ph.href, "https://phantom.app/ul/browse/https%3A%2F%2Fegress-exit.vercel.app%2F%3Fdemo%3D1?ref=https%3A%2F%2Fegress-exit.vercel.app");
  assert.equal(sf.href, "https://solflare.com/ul/v1/browse/https%3A%2F%2Fegress-exit.vercel.app%2F%3Fdemo%3D1?ref=https%3A%2F%2Fegress-exit.vercel.app");
  assert.deepEqual(INSTALL_LINKS.map((l) => l.name), ["Phantom", "Solflare", "Backpack"]);
});
