"use client";
/** Presentation: one holding as a floor-plan door, with an expandable evidence panel. */
import { useEffect, useState } from "react";
import { usd, pct, LABEL, short, PLAIN, FLAG_PLAIN } from "./format";

export function Door({ verdict, open, delay = 0 }) {
  const target = verdict === "unknown" ? 30 : verdict === "stuck" ? 6 : verdict === "squeeze" ? Math.max(22, Math.min(55, open * 70)) : 82;
  const [angle, setAngle] = useState(0);
  useEffect(() => { const t = setTimeout(() => setAngle(target), 250 + delay); return () => clearTimeout(t); }, [target, delay]);
  const r = 46, rad = (angle * Math.PI) / 180;
  const x = 27 + r * Math.cos(-rad), y = 70 + r * Math.sin(-rad);
  return (
    <svg className={"door door-" + verdict} viewBox="0 0 120 92" aria-hidden="true">
      <path d="M2 70H27M73 70H118" className="wall" />
      <rect x="23" y="66" width="4" height="8" className="jamb" /><rect x="73" y="66" width="4" height="8" className="jamb" />
      <path d={"M73 70A46 46 0 0 0 " + (27 + r * Math.cos(-1.43)).toFixed(1) + " " + (70 + r * Math.sin(-1.43)).toFixed(1)} className="arc" />
      <line x1="27" y1="70" x2={x.toFixed(2)} y2={y.toFixed(2)} className="leaf" style={{ transition: "all 1.1s cubic-bezier(.2,.9,.25,1.15)" }} />
      <circle cx="27" cy="70" r="2.6" className="hinge" />
      {verdict === "stuck" && <path d="M44 52l12 12M56 52L44 64" className="xmark" />}
    </svg>
  );
}

function Holders({ h }) {
  if (!h.holders) return null;
  const parts = [["Top 10", h.holders.top10, "#FF5A4E"], ["11–20", h.holders.next10, "#FFB547"], ["21–40", h.holders.next20, "#C9D6CD"], ["Everyone else", h.holders.rest, "#2E3D35"]];
  return (
    <div className="holders">
      <div className="mini-k">Who holds the supply</div>
      <div className="bar" role="img" aria-label={"Top 10 wallets hold " + h.holders.top10.toFixed(0) + "% of supply"}>
        {parts.map(([k, v, col]) => <span key={k} style={{ width: Math.max(0, v) + "%", background: col }} />)}
      </div>
      <div className="bar-legend">{parts.map(([k, v, col]) => <span key={k}><i style={{ background: col }} />{k} {v.toFixed(0)}%</span>)}</div>
      {h.devHolding != null && h.devHolding > 0 && <div className="mini-note">Developer wallet holds {h.devHolding.toFixed(1)}%</div>}
    </div>
  );
}

function Trades({ h }) {
  const [t, setT] = useState(null);
  useEffect(() => {
    if (h.tokenType === "native") return;
    let live = true;
    fetch("/api/token?address=" + h.address + "&position=" + h.value).then((r) => r.json()).then((j) => live && setT(j)).catch(() => live && setT({ error: "Recent trades are unavailable right now." }));
    return () => { live = false; };
  }, [h.address, h.value, h.tokenType]);
  if (h.tokenType === "native") return null;
  if (!t) return <div className="trades"><div className="mini-k">Recent sells</div><div className="mini-note">Checking recent trades…</div></div>;
  if (t.error) return <div className="trades"><div className="mini-k">Recent sells</div><div className="mini-note">{t.error}</div></div>;
  return (
    <div className="trades">
      <div className="mini-k">Recent sells{t.source === "snapshot" ? " · recorded" : ""}</div>
      {t.sells > 0 && <div className="trade-row"><span>Largest single sell</span><b>{usd(t.largestSell)}</b></div>}
      {t.sells > 0 && <div className="trade-row"><span>Typical sell</span><b>{usd(t.medianSell)}</b></div>}
      <div className="mini-note">{t.note} Based on the last {t.count} trades{t.spanHours != null ? " over " + (t.spanHours < 1 / 60 ? Math.max(1, Math.round(t.spanHours * 3600)) + " s" : t.spanHours < 1 ? Math.round(t.spanHours * 60) + " min" : t.spanHours.toFixed(1) + " h") : ""}.</div>
    </div>
  );
}

/** Plain next step for a door. */
export function nextStep(h) {
  if (h.verdict === "unknown") return "Unknown: check the pools yourself before counting on this.";
  if (h.verdict === "stuck") return h.est.basis === "quote" && !h.flags.some((f) => f.level === "red") ? "Sell at most " + usd(h.est.sellableAt2) + " at under 2% price impact." : "Don't count on selling this.";
  if (h.est.sellableAt2 >= h.value) return "Sell all of it at under 2% price impact.";
  return "Sell up to " + usd(h.est.sellableAt2) + " at under 2% price impact, then wait.";
}

const CROWD_NAME = { packed: "Packed", party: "Private Party", empty: "Empty Room" };

/** Estimate vs live quote. */
function QuoteCompare({ h }) {
  const q = h.quote;
  const quoted = h.est.basis === "quote";
  return (
    <div className="compare">
      <div className="mini-k">Estimate vs live quote</div>
      <div className="cmp-grid">
        <div><span className="k">Estimate (pool math)</span><b className="num">{h.reserveKnown || h.tokenType === "native" ? usd(h.est.model.receive) : "Unknown"}</b><span className="sub">{h.reserveKnown || h.tokenType === "native" ? pct(h.est.model.slip) + " price impact" : "no liquidity data"}</span></div>
        <div><span className="k">Live quote (Jupiter → USDC)</span>{quoted ? <><b className="num">{usd(q.outUsd)}</b><span className="sub">{q.self ? "already USDC" : pct(h.est.slip) + " below CoinGecko value"}{q.route && !q.self ? " · via " + q.route : ""}</span></> : <><b>Estimate only</b><span className="sub">{q && !q.ok ? (q.reason === "no_route" ? "Jupiter found no route to USDC" : q.reason === "rate_limited" ? "quote service busy, try again shortly" : "quote unavailable right now") : "quotes run for the 10 largest holdings"}</span></>}</div>
      </div>
    </div>
  );
}

/** Crowd check: headcount, verdict with thresholds, and the dance floor (one dot per wallet). */
export function Crowd({ h }) {
  const c = h.crowd;
  if (!c) return h.tokenType === "native" ? null : <div className="crowd"><div className="mini-k">Crowd check</div><p className="mini-note">{h.locksChecked ? "No pool found to check." : "Crowd is checked for the 12 largest tokens only."}</p></div>;
  if (c.error) return <div className="crowd"><div className="mini-k">Crowd check</div><p className="mini-note">Recent trades are unavailable right now, so the crowd wasn't checked.</p></div>;
  const max = Math.max(...c.dots.map((d) => d.v), 1);
  const rest = c.wallets - c.dots.length;
  return (
    <div className="crowd">
      <div className="mini-k">Crowd check{c.pool?.name ? " · " + c.pool.name : ""}</div>
      <p className="headcount"><span className={"cv cv-" + c.verdict}>{CROWD_NAME[c.verdict]}</span> {c.headline}</p>
      {c.trades > 0 && (
        <dl className="crowd-stats">
          <div><dt>Trades vs wallets</dt><dd>{c.trades}{c.capped ? " (newest 300)" : ""} vs {c.wallets}</dd></div>
          <div><dt>Top 5 wallets' share of volume</dt><dd>{Math.round(c.top5Share * 100)}%</dd></div>
          <div><dt>Wallets that bought and sold</dt><dd>{c.bothSides}</dd></div>
        </dl>
      )}
      {c.dots.length > 0 && (
        <>
          <ul className="floor" aria-label={"Dance floor: " + c.wallets + " wallets, dot size is trade volume"}>
            {c.dots.map((d, i) => {
              const size = 8 + Math.round(Math.sqrt(d.v / max) * 30);
              const side = d.b && d.s ? "both" : d.b ? "buy" : "sell";
              return (
                <li key={d.w} style={{ animationDelay: Math.min(i, 30) * 18 + "ms" }}>
                  <a className={"dot dot-" + side} style={{ width: size, height: size }} href={"https://solscan.io/account/" + d.w} target="_blank" rel="noreferrer"
                    aria-label={"Wallet " + short(d.w) + ": " + usd(d.v) + " volume, " + d.b + " buys, " + d.s + " sells. Opens Solscan"} title={short(d.w) + " · " + usd(d.v) + " · " + d.b + " buys / " + d.s + " sells"} />
                </li>
              );
            })}
          </ul>
          <div className="bar-legend"><span><i className="dot-buy" />only bought</span><span><i className="dot-sell" />only sold</span><span><i className="dot-both" />bought and sold</span>{rest > 0 && <span>+{rest} smaller wallets not shown</span>}</div>
        </>
      )}
      <p className="mini-note">Packed: 25+ wallets and the top 5 under 70% of volume. Private Party: under 25 wallets, or the top 5 at 70%+. Empty Room: under 10 trades or under 5 wallets in 24 h. A small crowd isn't proof of anything; it means fewer wallets to sell to.</p>
    </div>
  );
}

export function DataBadge() {
  return <p className="data-badge">Data by CoinGecko API</p>;
}

export function HoldingCard({ h, i, defaultOpen }) {
  const [openPanel, setOpenPanel] = useState(Boolean(defaultOpen));
  return (
    <article className={"card v-" + h.verdict} style={{ animationDelay: Math.min(i, 12) * 60 + "ms" }}>
      <button className="card-main" onClick={() => setOpenPanel(!openPanel)} aria-expanded={openPanel}>
        <Door verdict={h.verdict} open={h.est.openFraction} delay={Math.min(i, 12) * 90} />
        <div className="card-body">
          <div className="row"><span className="sym">{h.symbol}</span><span className="val">{usd(h.value)}</span></div>
          {h.name && h.name !== h.symbol && <div className="tok-name">{h.name}</div>}
          <div className="tags"><span className={"verdict tag-" + h.verdict}>{LABEL[h.verdict]}</span><span className={"basis" + (h.est.basis === "quote" ? " live" : "")}>{h.est.basis === "quote" ? "Live quote" : "Estimate only"}</span></div>
          <p className="next"><b>Next step:</b> {nextStep(h)}</p>
          <p className="reason">{h.reason}</p>
          {h.crowd && !h.crowd.error && <p className={"hc hc-" + h.crowd.verdict}>{h.crowd.headline}</p>}
        </div>
      </button>
      {openPanel && (
        <div className="detail">
          <dl>
            <div><dt>If you sold it all now</dt><dd>{h.verdict === "unknown" ? "Unknown" : "~" + usd(h.est.receive) + " back (" + pct(h.est.slip) + (h.est.basis === "quote" ? " below value, live quote)" : " price impact, est.)")}</dd></div>
            <div><dt>Sellable at ≤2% impact</dt><dd>{h.verdict === "unknown" ? "Unknown" : h.est.sellableAt2 >= h.value ? "All of it" : usd(h.est.sellableAt2)}</dd></div>
            <div><dt>Liquidity, all pools</dt><dd>{h.reserveKnown || h.tokenType === "native" ? usd(h.reserve) : "Unknown"}</dd></div>
            {h.ageDays != null && <div><dt>Oldest pool</dt><dd>{h.ageDays < 1 ? "under a day" : Math.round(h.ageDays) + " days"}</dd></div>}
          </dl>
          <p className="plain">{PLAIN.impact}</p>
          <QuoteCompare h={h} />
          <Crowd h={h} />
          <Holders h={h} />
          <Trades h={h} />
          {h.flags.length > 0 && <ul className="flags">{h.flags.map((f, k) => <li key={k} className={"flag-" + f.level}>{f.text}{FLAG_PLAIN[f.code] && <span className="plain">{FLAG_PLAIN[f.code]}</span>}</li>)}</ul>}
          {h.pools.length > 0 && (
            <table className="pools"><thead><tr><th>Pool</th><th>DEX</th><th>Liquidity</th></tr></thead>
              <tbody>{h.pools.slice(0, 4).map((p) => <tr key={p.address}><td><a href={"https://www.geckoterminal.com/solana/pools/" + p.address} target="_blank" rel="noreferrer">{p.name}</a></td><td>{p.dex}</td><td>{usd(p.reserveUsd)}</td></tr>)}</tbody></table>
          )}
          {!h.locksChecked && <p className="mini-note">Locks (freeze/mint authority, holders) are checked for the largest tokens only. This one was sized from liquidity alone.</p>}
          <p className="mint">Mint <code>{h.address}</code></p>
          <DataBadge />
        </div>
      )}
    </article>
  );
}
