"use client";
/** Page orchestrator: input, wallet connect, request state. Presentation lives in /components. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Door, HoldingCard } from "../components/HoldingCard";
import { Results, Skeleton } from "../components/Results";
import Link from "next/link";
import { PreBuyForm } from "../components/PreBuy";

/** One-click examples that show all three lights (checked live on 13 Dec 2026; lights follow live data and can change). */
const EXAMPLES = [
  { sym: "JUP", q: "JUP", light: "Green", door: "walk" },
  { sym: "CBUCKS", q: "demo", light: "Amber", door: "squeeze" },
  { sym: "Stimmy", q: "HgKjC2bdRuLKmNBiwZXYFJLyUoZAqb8reUXFLEjdbonk", light: "Red", door: "stuck" },
];
import { short, usd, PLAIN } from "../components/format";
import { SiteHeader, SiteFooter } from "../components/SiteChrome";
import { Watchlist } from "../components/Watchlist";
import { TokenWatchlist } from "../components/TokenWatch";
import { readSnap, writeSnap, addMany, readWatch } from "../components/watch-store";
import { snapshotOf, diffSnapshots, parseWatchParam } from "../lib/watch";
import { connectWallet, isMobileUA, deepLinks, INSTALL_LINKS } from "../lib/wallet-connect";

/** What happened when Connect wallet was pressed. Read-only: Egress only asks for the public address. */
function ConnectNote({ cn }) {
  if (!cn) return null;
  if (cn.kind === "mobile") {
    return (
      <div className="connect-note" role="alert">
        <p>No wallet found in this browser. Open Egress inside your wallet app to connect, or paste an address instead.</p>
        <p className="cn-links">{deepLinks(cn.url, cn.origin).map((l) => <a key={l.name} className="btn outline sm" href={l.href}>Open in {l.name}</a>)}</p>
      </div>
    );
  }
  if (cn.kind === "install") {
    return (
      <div className="connect-note" role="alert">
        <p>No Solana wallet found in this browser. Install {INSTALL_LINKS.map((l, i) => <span key={l.name}>{i > 0 ? (i === INSTALL_LINKS.length - 1 ? " or " : ", ") : ""}<a href={l.href} target="_blank" rel="noreferrer">{l.name}</a></span>)}, or paste an address instead.</p>
        <p className="fine">Connect only reads your public address. It never asks you to sign anything.</p>
      </div>
    );
  }
  return <div className="connect-note" role="alert"><p>{cn.text}</p></div>;
}

const VALID = (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);

const EXPLAIN = [
  { v: "walk", open: 1, t: "Open · easy to sell", d: "You could sell all of it and the price barely moves." },
  { v: "squeeze", open: 0.5, t: "Narrow · sell in pieces", d: "Selling it all at once costs a lot, or there is a warning. Sell a bit at a time." },
  { v: "stuck", open: 0, t: "Jammed · hard to sell", d: "Almost no buyers, a lock, or a fake token. Don't count on getting anything." },
];

const getJson = (url) => fetch(url).then(async (r) => { const j = await r.json().catch(() => null); return r.ok && j && !j.error ? j : null; }).catch(() => null);

export default function Home() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [wallet, setWallet] = useState(null);
  const [cn, setCn] = useState(null);
  const [openSym, setOpenSym] = useState(null);
  const [diff, setDiff] = useState(null);
  const [incoming, setIncoming] = useState([]);

  const seq = useRef(0);
  const [refreshing, setRefreshing] = useState(false);

  /** Show a result, remember it for "since your last check" (live data only) and put it in the address bar. */
  const show = useCallback((j, q, { demo: isDemo = false, scroll = true, final = true } = {}) => {
    if (final && j.source === "live") {
      const next = snapshotOf(j);
      setDiff(diffSnapshots(readSnap(j.wallet), next));
      writeSnap(j.wallet, next);
    } else if (final) setDiff(null);
    setState({ status: "done", data: j, demo: isDemo });
    setRefreshing(!final);
    try { const u = new URL(window.location.href); u.search = isDemo ? "?demo=1" : "?address=" + j.wallet; window.history.replaceState(null, "", u); } catch {}
    if (scroll) requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  const run = useCallback(async (q, label) => {
    const mine = ++seq.current;
    setState({ status: "loading", label }); setRefreshing(false);
    try {
      const r = await fetch("/api/wallet?" + q);
      const j = await r.json().catch(() => ({ error: "Unexpected response from the server." }));
      if (mine !== seq.current) return;
      if (!r.ok || j.error) return setState({ status: "error", error: j.error || "Something went wrong." });
      show(j, q);
    } catch { if (mine === seq.current) setState({ status: "error", error: "Network problem. Try again, or see a trapped token in the demo wallet." }); }
  }, [show]);

  /**
   * The demo: the recorded sample appears at once (labelled Sample), live data swaps in when it arrives.
   * If live data fails, the sample stays and says so. Never a blank screen.
   */
  const demo = useCallback(async () => {
    const mine = ++seq.current;
    setState({ status: "loading", label: "the demo wallet" }); setRefreshing(false);
    let liveDone = false, shown = false;
    const sampleP = getJson("/api/wallet?demo=1&sample=1");
    const liveP = getJson("/api/wallet?demo=1");
    sampleP.then((j) => { if (j && !liveDone && mine === seq.current) { shown = true; show(j, "demo=1", { demo: true, final: false }); } });
    const live = await liveP; liveDone = true;
    if (mine !== seq.current) return;
    if (live) return show(live, "demo=1", { demo: true, scroll: !shown });
    const sample = await sampleP;
    if (mine !== seq.current) return;
    if (sample) return show({ ...sample, note: "Live data was unavailable, so this is the recorded sample." }, "demo=1", { demo: true, scroll: !shown });
    setState({ status: "error", error: "We couldn't reach Egress just now. Check your connection and try again." });
  }, [show]);

  async function connect() {
    setCn(null);
    const r = await connectWallet(window);
    if (r.ok) { setWallet(r.address); setAddress(r.address); run("address=" + r.address, "your wallet"); return; }
    if (r.kind === "none") {
      if (isMobileUA(navigator.userAgent)) setCn({ kind: "mobile", url: window.location.href.split("#")[0], origin: window.location.origin });
      else setCn({ kind: "install" });
    } else setCn({ kind: r.kind, text: r.text });
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const ck = q.get("check"); // old Blink and share links: /?check=<mint>&usd=<n>
    if (ck && VALID(ck)) { window.location.replace("/check/" + ck + "?amount=" + (Number(q.get("usd")) >= 1 ? Number(q.get("usd")) : 500)); return; }
    if (q.get("open")) setOpenSym(q.get("open").toLowerCase());
    const shared = parseWatchParam(q.get("watch"), VALID);
    if (shared.length) { const have = new Set(readWatch().map((w) => w.address)); setIncoming(shared.filter((a) => !have.has(a))); }
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (q.get("demo") === "1") demo();
    else if (q.get("address")) { setAddress(q.get("address")); run("address=" + encodeURIComponent(q.get("address")), "that wallet"); }
    else { // Warm the free recorded sample while the visitor reads, so the demo opens instantly.
      const warm = () => fetch("/api/wallet?demo=1&sample=1").catch(() => {});
      if ("requestIdleCallback" in window) requestIdleCallback(warm); else setTimeout(warm, 1500);
    }
  }, [run, demo]);

  const busy = state.status === "loading";
  return (
    <main id="main">
      <SiteHeader />

      <section className="hero">
        <div className="hero-copy">
          <h1>Thinking of buying? <em>Check the exit first.</em></h1>
          <p className="lede">Type a token and how much you'd spend. Egress shows what you'd get back if you sold it again today, using real trading-pool data.</p>
          <div className="pb-home" id="before-you-buy">
            <PreBuyForm />
            <nav className="ex-chips" aria-label="One-click examples, $1,000 each">
              <span className="ex-chips-k" aria-hidden="true">Try:</span>
              {EXAMPLES.map((x) => (
                <Link key={x.sym} className={"ex-chip ex-" + x.door} href={"/check/" + x.q + "?amount=1000"} aria-label={"Check " + x.sym + " with $1,000, an example of " + (x.light === "Amber" ? "an " : "a ") + x.light.toLowerCase() + " light"}>
                  <span className="dot" aria-hidden="true" />{x.sym}<span className="ex-chip-l">{x.light}</span>
                </Link>
              ))}
            </nav>
            <p className="fine">New to this? <Link href="/check/demo?amount=2000">Try the demo token</Link>, a real token with a narrow way out. Read-only: Egress never asks you to sign anything.</p>
          </div>
          <div className="own" role="group" aria-labelledby="own-h">
            <h2 className="own-h" id="own-h">Already holding tokens? Check your wallet</h2>
            <form className="ask" onSubmit={(e) => { e.preventDefault(); if (address.trim()) run("address=" + encodeURIComponent(address.trim()), "that wallet"); }}>
              <label htmlFor="addr" className="sr-only">Solana wallet address or .sol name</label>
              <input id="addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Paste a Solana wallet address or name.sol" spellCheck={false} autoComplete="off" />
              <button type="submit" className="btn outline" disabled={!address.trim() || busy}>{busy && state.label !== "the demo wallet" ? "Checking…" : "Check my wallet"}</button>
              <button type="button" className="btn ghost" onClick={connect} disabled={busy}>{wallet ? "Connected " + short(wallet) : "Connect wallet"}</button>
            </form>
            <ConnectNote cn={cn} />
            <button className="btn outline sm demo-wallet" onClick={demo} disabled={busy}>{busy && state.label === "the demo wallet" ? "Finding one…" : "See a trapped token"}</button>
          </div>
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

      <div aria-live="polite" className="sr-only">{busy ? "Checking " + state.label : state.status === "done" ? "Results ready" : ""}</div>
      {busy && <Skeleton />}
      {state.status === "error" && (
        <section className="status err" role="alert">
          <span>{state.error}</span>
          <button className="btn ghost sm" onClick={demo}>See a trapped token</button>
        </section>
      )}
      {state.status === "done" && state.data && <Results d={state.data} openSym={openSym} isDemo={state.demo} onDemo={demo} diff={diff} refreshing={refreshing} />}

      <Watchlist defaultOpen={incoming.length > 0} onOpen={(a) => { setAddress(a); run("address=" + a, "that wallet"); }} />
      <TokenWatchlist />

      <section className="plain-words" aria-labelledby="pw-h">
        <h2 id="pw-h">In plain English</h2>
        <ul>{["impact", "impostor", "freeze", "mint", "crowd"].map((k) => { const [t, ...rest] = PLAIN[k].split(": "); return <li key={k}><b>{t}</b> {rest.join(": ")}</li>; })}</ul>
      </section>

      <section className="how" id="how">
        <h2>How it works <a className="more" href="/methodology">Full method and FAQ →</a></h2>
        <div className="how-grid">
          <div><span className="step">01</span><b>Before you buy</b><p>CoinGecko's onchain data gives the token's price and how much money sits in its trading pools. Jupiter quotes your buy and selling it straight back.</p></div>
          <div><span className="step">02</span><b>What you would get</b><p>A live Jupiter quote to USDC for the 10 largest tokens; otherwise an estimate from pool size. Losing under 2% is open, over 10% is jammed.</p></div>
          <div><span className="step">03</span><b>Warnings</b><p>GeckoTerminal token data adds freeze and mint rights, trap flags, who holds the supply, pool age and fake tickers.</p></div>
          <div><span className="step">04</span><b>The proof</b><p>Press Why? on any token to see the evidence: holders, recent sells, pools and the crowd check.</p></div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
