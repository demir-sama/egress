"use client";
/** Presentation: wallet summary, verdict legend, door grid, empty state and attribution. */
import { useEffect, useState } from "react";
import { isWatched, toggleWatch } from "./watch-store";
import { HoldingCard, DataBadge } from "./HoldingCard";
import { Reveal } from "./Reveal";
import { usd } from "./format";
import { ExitGap } from "./ExitGap";

export function Skeleton() {
  return (
    <section className="results" aria-hidden="true">
      <div className="summary skel"><div /><div /><div /><div className="big" /></div>
      <div className="grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="card skel-card" style={{ animationDelay: i * 80 + "ms" }} />)}</div>
    </section>
  );
}

const VLABEL = { walk: "open", squeeze: "narrow", stuck: "jammed", unknown: "unknown" };

/** "Since your last check" panel. @param {{ diff: ReturnType<typeof import("../lib/watch").diffSnapshots> | null, watched: boolean }} p */
function Changes({ diff, watched }) {
  if (!diff) return null;
  if (diff.since == null) return watched ? <p className="changes first">Watching this wallet. Next time you open it, Egress shows which doors moved.</p> : null;
  const when = new Date(diff.since).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  if (!diff.moved.length && !diff.added.length && !diff.removed.length) return null;
  return (
    <div className="changes moved" role="status">
      <b>Since your last check ({when}):</b>
      <ul>
        {diff.moved.map((m) => <li key={m.mint}><span className="sym-sm">{m.symbol}</span> <span className={"t-" + m.from}>{VLABEL[m.from]}</span> → <span className={"t-" + m.to}>{VLABEL[m.to]}</span></li>)}
        {diff.added.length > 0 && <li>New: {diff.added.slice(0, 6).join(", ")}{diff.added.length > 6 ? " +" + (diff.added.length - 6) : ""}</li>}
        {diff.removed.length > 0 && <li>Gone: {diff.removed.slice(0, 6).join(", ")}{diff.removed.length > 6 ? " +" + (diff.removed.length - 6) : ""}</li>}
      </ul>
    </div>
  );
}

/** Why come back: one plain strip after the doors. Reuses Watch, Copy link and the Blink link. */
function ComeBack({ d, isDemo, watched, copied, onCopy }) {
  return (
    <section className="comeback" aria-labelledby="cb-h">
      <h3 id="cb-h">Prices and buyers change every day</h3>
      <p>Check again before you sell. Watch this wallet and Egress shows which doors moved since your last check. Or share the check: the link opens this same result.</p>
      <p className="cb-actions">
        <button className={"btn " + (watched ? "outline" : "primary") + " sm"} aria-pressed={watched} onClick={() => toggleWatch(d.wallet)}>{watched ? "Watching this wallet" : "Watch this wallet"}</button>
        <button className="btn outline sm" onClick={onCopy}>{copied ? "Link copied" : "Copy link to this check"}</button>
        <a className="btn ghost sm" href={"/api/card?" + (isDemo ? "demo=1" : "address=" + d.wallet)} target="_blank" rel="noreferrer">Share card</a>
      </p>
      <Useful where={isDemo ? "demo" : "wallet"} />
    </section>
  );
}

/** "Was this useful?" Counts only: the server stores yes/no and where, nothing about you. */
export function Useful({ where }) {
  const [sent, setSent] = useState(null);
  useEffect(() => { try { setSent(localStorage.getItem("egress:useful:" + where)); } catch {} }, [where]);
  async function send(answer) {
    setSent(answer);
    try { localStorage.setItem("egress:useful:" + where, answer); } catch {}
    fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ answer, where }) }).catch(() => {});
  }
  if (sent) return <p className="useful" role="status">Thanks. Your answer was counted (no personal data).</p>;
  return (
    <p className="useful"><span id={"u-" + where}>Was this useful?</span>{" "}
      <button className="btn ghost sm" aria-describedby={"u-" + where} onClick={() => send("yes")}>Yes</button>{" "}
      <button className="btn ghost sm" aria-describedby={"u-" + where} onClick={() => send("no")}>No</button>
    </p>
  );
}

export function Results({ d, openSym, isDemo, onDemo, diff, refreshing }) {
  const [copied, setCopied] = useState(false);
  const [watched, setWatched] = useState(false);
  useEffect(() => {
    const sync = () => setWatched(isWatched(d.wallet));
    sync(); window.addEventListener("egress:watch", sync);
    return () => window.removeEventListener("egress:watch", sync);
  }, [d.wallet]);
  const empty = d.holdings.length === 0;
  return (
    <section id="results" className="results" aria-label="Exit check results">
      {!empty && <ExitGap d={d} />}
      {!empty && <p className="sub wallet-line">Wallet {d.solName ? <><b>{d.solName}</b> = </> : null}<span className="mono">{d.wallet?.slice(0, 6)}…{d.wallet?.slice(-6)}</span>{d.solName ? " (name looked up with Solana Name Service)" : ""}. <DataBadge /></p>}
      {!empty && <Reveal d={d} refreshing={refreshing} />}
      <div className="legend">
        {!empty && (
          <span className="actions">
            <button className={"src watch-btn" + (watched ? " on" : "")} aria-pressed={watched} onClick={() => toggleWatch(d.wallet)}>{watched ? "★ Watching" : "☆ Watch"}</button>
            <a className="src share" href={"/api/card?" + (isDemo ? "demo=1" : "address=" + d.wallet)} target="_blank" rel="noreferrer">Share card</a>
            <button className="src copy" onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Link copied" : "Copy link"}</button>
          </span>
        )}
        <span className={"src " + d.source}>{d.source === "live" ? "Live data" : "Sample · recorded " + new Date(d.capturedAt).toUTCString().slice(5, 22) + " UTC"}</span>
      </div>
      {d.source !== "live" && d.note && <p className="mini-note">{d.note}</p>}
      {d.tier === "demo" && <div className="limited" role="note"><b>Free plan mode.</b> The limits are listed under "What this check covered". <a href="/methodology#limited-mode">What this means</a></div>}
      <Changes diff={diff} watched={watched} />
      {empty ? (
        <div className="empty">
          <svg viewBox="0 0 240 120" aria-hidden="true"><path d="M10 100H230M10 100V20H230V100" className="wall" /><path d="M100 100V60h40v40" className="arc" /></svg>
          <h3>Nothing to check here.</h3>
          <p>This wallet holds no token worth more than $1 on Solana. Try another address, or see a trapped token in the demo wallet.</p>
          <button className="btn primary" onClick={onDemo}>See a trapped token</button>
        </div>
      ) : (
        <div className="grid">
          {d.holdings.map((h, i) => (
            <HoldingCard key={h.address + i} h={h} d={d} i={i} defaultOpen={Boolean(openSym) && (h.address?.toLowerCase().startsWith(openSym) || (openSym.length < 12 && h.symbol?.toLowerCase() === openSym))} />
          ))}
        </div>
      )}
      {!empty && <ComeBack d={d} isDemo={isDemo} watched={watched} copied={copied} onCopy={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }} />}
      {d.uncheckedLocks > 0 && <p className="mini-note">Safety checks (freeze, mint, holders) cover the {d.lockLimit || 12} largest tokens. {d.uncheckedLocks} smaller holding{d.uncheckedLocks > 1 ? "s were" : " was"} judged on liquidity only.</p>}
      <footer className="attrib">
        <span><a href="https://www.coingecko.com/en/api?utm_source=egress&utm_medium=referral" target="_blank" rel="noreferrer">Data by CoinGecko API</a></span>
        <span><a href="https://www.geckoterminal.com/?utm_source=egress&utm_medium=referral" target="_blank" rel="noreferrer">On-chain data provided by GeckoTerminal</a></span>
        <span>Sell quotes by <a href="https://jup.ag" target="_blank" rel="noreferrer">Jupiter</a> (read-only)</span>
        <span className="note">Estimates use total pool liquidity (constant-product approximation); live quotes are Jupiter's best route to USDC at the moment of the check. Not financial advice.</span>
      </footer>
    </section>
  );
}
