"use client";
/** Presentation: wallet summary, verdict legend, door grid, empty state and attribution. */
import { useState } from "react";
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

export function Results({ d, openSym, isDemo, onDemo }) {
  const [copied, setCopied] = useState(false);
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
            <a className="src share" href={"/api/card?" + (isDemo ? "demo=1" : "address=" + d.wallet)} target="_blank" rel="noreferrer">Share card</a>
            <button className="src copy" onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Link copied" : "Copy link"}</button>
          </span>
        )}
        <span className={"src " + d.source}>{d.source === "live" ? "Live data" : "Recorded snapshot · " + new Date(d.capturedAt).toUTCString().slice(5, 22) + " UTC"}</span>
      </div>
      {d.source !== "live" && d.note && <p className="mini-note">{d.note}</p>}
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
      {d.uncheckedLocks > 0 && <p className="mini-note">Locks were checked for the 12 largest tokens. {d.uncheckedLocks} smaller holding{d.uncheckedLocks > 1 ? "s were" : " was"} judged on liquidity only.</p>}
      <footer className="attrib">
        <span>Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Coingecko</a></span>
        <span>On-chain data provided by <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">GeckoTerminal</a></span>
        <span className="note">Price impact is an estimate from total pool liquidity (constant-product approximation). Not financial advice.</span>
      </footer>
    </section>
  );
}
