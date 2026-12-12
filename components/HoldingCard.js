"use client";
/** Presentation: one holding as a floor-plan door, with an expandable evidence panel. */
import { useEffect, useState } from "react";
import { usd, pct, LABEL } from "./format";

export function Door({ verdict, open, delay = 0 }) {
  const target = verdict === "stuck" ? 6 : verdict === "squeeze" ? Math.max(22, Math.min(55, open * 70)) : 82;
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

export function HoldingCard({ h, i, defaultOpen }) {
  const [openPanel, setOpenPanel] = useState(Boolean(defaultOpen));
  return (
    <article className={"card v-" + h.verdict} style={{ animationDelay: i * 60 + "ms" }}>
      <button className="card-main" onClick={() => setOpenPanel(!openPanel)} aria-expanded={openPanel}>
        <Door verdict={h.verdict} open={h.est.openFraction} delay={i * 90} />
        <div className="card-body">
          <div className="row"><span className="sym">{h.symbol}</span><span className="val">{usd(h.value)}</span></div>
          {h.name && h.name !== h.symbol && <div className="tok-name">{h.name}</div>}
          <div className={"verdict tag-" + h.verdict}>{LABEL[h.verdict]}</div>
          <p className="reason">{h.reason}</p>
        </div>
      </button>
      {openPanel && (
        <div className="detail">
          <dl>
            <div><dt>If you sold it all now</dt><dd>~{usd(h.est.receive)} back ({pct(h.est.slip)} lost to price impact, est.)</dd></div>
            <div><dt>Sellable at ≤2% cost</dt><dd>{h.est.sellableAt2 >= h.value ? "All of it" : usd(h.est.sellableAt2)}</dd></div>
            <div><dt>Liquidity, all pools</dt><dd>{usd(h.reserve)}</dd></div>
            {h.ageDays != null && <div><dt>Oldest pool</dt><dd>{h.ageDays < 1 ? "under a day" : Math.round(h.ageDays) + " days"}</dd></div>}
          </dl>
          <Holders h={h} />
          <Trades h={h} />
          {h.flags.length > 0 && <ul className="flags">{h.flags.map((f, k) => <li key={k} className={"flag-" + f.level}>{f.text}</li>)}</ul>}
          {h.pools.length > 0 && (
            <table className="pools"><thead><tr><th>Pool</th><th>DEX</th><th>Liquidity</th></tr></thead>
              <tbody>{h.pools.slice(0, 4).map((p) => <tr key={p.address}><td><a href={"https://www.geckoterminal.com/solana/pools/" + p.address} target="_blank" rel="noreferrer">{p.name}</a></td><td>{p.dex}</td><td>{usd(p.reserveUsd)}</td></tr>)}</tbody></table>
          )}
          {!h.locksChecked && <p className="mini-note">Locks (freeze/mint authority, holders) are checked for the 12 largest tokens only. This one was sized from liquidity alone.</p>}
          <p className="mint">Mint <code>{h.address}</code></p>
        </div>
      )}
    </article>
  );
}

