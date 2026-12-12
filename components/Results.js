"use client";
/** Presentation: wallet summary, verdict legend, door grid, empty state and attribution. */
import { useEffect, useState } from "react";
import { isWatched, toggleWatch } from "./watch-store";
import { HoldingCard } from "./HoldingCard";
import { usd } from "./format";

export function Skeleton() {
  return (
    <section className="results" aria-hidden="true">
      <div className="summary skel"><div /><div /><div /><div className="big" /></div>
      <div className="grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="card skel-card" style={{ animationDelay: i * 80 + "ms" }} />)}</div>
    </section>
  );
}

const VLABEL = { walk: "walk out", squeeze: "squeeze", stuck: "stuck" };

/** "Since your last check" panel. @param {{ diff: ReturnType<typeof import("../lib/watch").diffSnapshots> | null, watched: boolean }} p */
function Changes({ diff, watched }) {
  if (!diff) return null;
  if (diff.since == null) return <p className="changes first">{watched ? "Watching this wallet. Next time you open it, Egress shows which doors moved." : "First check of this wallet in this browser. Watch it to see what changes next time."}</p>;
  const when = new Date(diff.since).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  if (!diff.moved.length && !diff.added.length && !diff.removed.length) return <p className="changes">No doors moved since your last check ({when}).</p>;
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

export function Results({ d, openSym, isDemo, onDemo, diff }) {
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
      <div className="summary">
        <div><span className="k">Wallet</span><span className="v mono">{d.wallet?.slice(0, 6)}…{d.wallet?.slice(-6)}</span></div>
        <div><span className="k">Holdings over $1</span><span className="v num">{d.holdings.length}</span></div>
        <div><span className="k">Total value</span><span className="v num">{usd(d.total)}</span></div>
        <div className="big"><span className="k">You could leave with</span><span className="v green num">{usd(d.cleanExit)}</span><span className="sub">today, at up to 2% price impact per token, skipping stuck ones</span></div>
      </div>
      <div className="legend">
        <span className="tag-walk"><i />{d.counts.walk} walk out</span><span className="tag-squeeze"><i />{d.counts.squeeze} squeeze through</span><span className="tag-stuck"><i />{d.counts.stuck} stuck</span>
        {!empty && (
          <span className="actions">
            <button className={"src watch-btn" + (watched ? " on" : "")} aria-pressed={watched} onClick={() => toggleWatch(d.wallet)}>{watched ? "★ Watching" : "☆ Watch"}</button>
            <a className="src share" href={"/api/card?" + (isDemo ? "demo=1" : "address=" + d.wallet)} target="_blank" rel="noreferrer">Share card</a>
            <button className="src copy" onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Link copied" : "Copy link"}</button>
          </span>
        )}
        <span className={"src " + d.source}>{d.source === "live" ? "Live data" : "Recorded snapshot · " + new Date(d.capturedAt).toUTCString().slice(5, 22) + " UTC"}</span>
      </div>
      {d.source !== "live" && d.note && <p className="mini-note">{d.note}</p>}
      {d.tier === "demo" && d.limits?.length > 0 && (
        <div className="limited" role="note"><b>Limited mode.</b> {d.limits.join(" ")} <a href="/methodology#limited-mode">What this means</a></div>
      )}
      <Changes diff={diff} watched={watched} />
      {empty ? (
        <div className="empty">
          <svg viewBox="0 0 240 120" aria-hidden="true"><path d="M10 100H230M10 100V20H230V100" className="wall" /><path d="M100 100V60h40v40" className="arc" /></svg>
          <h3>An empty room, no doors to check.</h3>
          <p>This wallet holds nothing worth over $1 on Solana. Try another address, or open the demo wallet.</p>
          <button className="btn ghost" onClick={onDemo}>Open the demo wallet</button>
        </div>
      ) : (
        <div className="grid">
          {d.holdings.map((h, i) => (
            <HoldingCard key={h.address + i} h={h} i={i} defaultOpen={Boolean(openSym) && (h.address?.toLowerCase().startsWith(openSym) || (openSym.length < 12 && h.symbol?.toLowerCase() === openSym))} />
          ))}
        </div>
      )}
      {d.uncheckedLocks > 0 && <p className="mini-note">Locks were checked for the {d.lockLimit || 12} largest tokens. {d.uncheckedLocks} smaller holding{d.uncheckedLocks > 1 ? "s were" : " was"} judged on liquidity only.</p>}
      <footer className="attrib">
        <span>Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Coingecko</a></span>
        <span>On-chain data provided by <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">GeckoTerminal</a></span>
        <span className="note">Price impact is an estimate from total pool liquidity (constant-product approximation). Not financial advice.</span>
      </footer>
    </section>
  );
}
