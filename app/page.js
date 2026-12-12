"use client";
/** Page orchestrator: input, wallet connect, request state. Presentation lives in /components. */
import { useCallback, useEffect, useState } from "react";
import { Door } from "../components/HoldingCard";
import { Results, Skeleton } from "../components/Results";
import { short } from "../components/format";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
import { Watchlist } from "../components/Watchlist";
import { readSnap, writeSnap, addMany, readWatch } from "../components/watch-store";
import { snapshotOf, diffSnapshots, parseWatchParam } from "../lib/watch";

const VALID = (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

const EXPLAIN = [
  { v: "walk", open: 1, t: "Walk out", d: "Sell all of it for under 2% price impact." },
  { v: "squeeze", open: 0.5, t: "Squeeze through", d: "Leave in pieces, or read the warning first." },
  { v: "stuck", open: 0, t: "Stuck", d: "Thin liquidity, an impostor ticker, or a lock." },
];

export default function Home() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [wallet, setWallet] = useState(null);
  const [openSym, setOpenSym] = useState(null);
  const [diff, setDiff] = useState(null);
  const [incoming, setIncoming] = useState([]);

  const run = useCallback(async (q, label) => {
    setState({ status: "loading", label });
    try {
      const r = await fetch("/api/wallet?" + q);
      const j = await r.json().catch(() => ({ error: "Unexpected response from the server." }));
      if (!r.ok || j.error) return setState({ status: "error", error: j.error || "Something went wrong." });
      // Compare with this browser's last check of the wallet, then save the new baseline.
      const next = snapshotOf(j);
      setDiff(diffSnapshots(readSnap(j.wallet), next));
      writeSnap(j.wallet, next);
      setState({ status: "done", data: j, demo: q.startsWith("demo") });
      try { const u = new URL(window.location.href); u.search = q.startsWith("demo") ? "?demo=1" : "?address=" + j.wallet; window.history.replaceState(null, "", u); } catch {}
      requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch { setState({ status: "error", error: "Network problem. Try again, or open the demo wallet." }); }
  }, []);
  const demo = useCallback(() => run("demo=1", "the demo wallet"), [run]);

  async function connect() {
    const p = window.phantom?.solana || window.solflare || window.backpack || window.solana;
    if (!p) return setState({ status: "error", error: "No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or paste an address instead." });
    try {
      const res = await p.connect();
      const pk = (res?.publicKey || p.publicKey)?.toString();
      if (!pk) throw new Error("no key");
      setWallet(pk); setAddress(pk); run("address=" + pk, "your wallet");
    } catch { setState({ status: "error", error: "Wallet connection was cancelled." }); }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("open")) setOpenSym(q.get("open").toLowerCase());
    const shared = parseWatchParam(q.get("watch"), VALID);
    if (shared.length) { const have = new Set(readWatch().map((w) => w.address)); setIncoming(shared.filter((a) => !have.has(a))); }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (q.get("demo") === "1") run("demo=1", "the demo wallet");
    else if (q.get("address")) { setAddress(q.get("address")); run("address=" + encodeURIComponent(q.get("address")), "that wallet"); }
  }, [run]);

  const busy = state.status === "loading";
  return (
    <main>
      <SiteHeader />

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Exit check for Solana wallets</p>
          <h1>Before you hold it, know if you can leave.</h1>
          <p className="lede">Paste any Solana wallet. Egress turns every token into a door and tells you, in plain words, whether you could actually sell it today.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); if (address.trim()) run("address=" + encodeURIComponent(address.trim()), "that wallet"); }}>
            <label htmlFor="addr" className="sr-only">Solana wallet address</label>
            <input id="addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Paste a Solana wallet address" spellCheck={false} autoComplete="off" />
            <button type="submit" className="btn primary" disabled={!address.trim() || busy}>{busy ? "Checking…" : "Check exits"}</button>
          </form>
          <div className="alt">
            <button className="btn ghost" onClick={demo} disabled={busy}>Try the demo wallet</button>
            <button className="btn ghost" onClick={connect} disabled={busy}>{wallet ? "Connected " + short(wallet) : "Connect wallet"}</button>
          </div>
          <p className="fine">Read-only. Egress reads your public address and never asks you to sign anything.</p>
        </div>
        <ol className="explain" aria-label="What the doors mean">
          {EXPLAIN.map((x, i) => (
            <li key={x.v} className={"ex ex-" + x.v}>
              <Door verdict={x.v} open={x.open} delay={300 + i * 220} />
              <div><b>{x.t}</b><span>{x.d}</span></div>
            </li>
          ))}
        </ol>
      </section>

      {incoming.length > 0 && (
        <section className="status import" role="status">
          <span>Someone shared {incoming.length} wallet{incoming.length > 1 ? "s" : ""} to watch.</span>
          <span><button className="btn primary sm" onClick={() => { addMany(incoming); setIncoming([]); }}>Add to my watchlist</button> <button className="btn ghost sm" onClick={() => setIncoming([])}>Dismiss</button></span>
        </section>
      )}
      <Watchlist onOpen={(a) => { setAddress(a); run("address=" + a, "that wallet"); }} />

      <div aria-live="polite" className="sr-only">{busy ? "Checking " + state.label : state.status === "done" ? "Results ready" : ""}</div>
      {busy && <Skeleton />}
      {state.status === "error" && (
        <section className="status err" role="alert">
          <span>{state.error}</span>
          <button className="btn ghost sm" onClick={demo}>Open the demo wallet</button>
        </section>
      )}
      {state.status === "done" && state.data && <Results d={state.data} openSym={openSym} isDemo={state.demo} onDemo={demo} diff={diff} />}

      <section className="how" id="how">
        <h2>Method <a className="more" href="/methodology">Full method and FAQ →</a></h2>
        <div className="how-grid">
          <div><span className="step">01</span><b>Holdings</b><p>Coingecko's onchain wallet balances for Solana give each token's USD value and its total liquidity across pools.</p></div>
          <div><span className="step">02</span><b>Exit cost</b><p>Selling value V into a pool side of half the liquidity costs about V ÷ (half-liquidity + V). Under 2% walks, over 10% is stuck.</p></div>
          <div><span className="step">03</span><b>Locks</b><p>GeckoTerminal token data adds freeze and mint authority, honeypot flags, holder concentration, pool age and impostor tickers.</p></div>
          <div><span className="step">04</span><b>Evidence</b><p>Open any door for the numbers: what you'd get back, who holds the supply, recent sell sizes and the pools behind it.</p></div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
