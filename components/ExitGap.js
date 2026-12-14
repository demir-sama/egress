"use client";
/** Exit Gap dashboard: displayed value vs estimated recoverable value, how the gap splits, what's at risk, and what the check covered. */
import { useEffect, useState } from "react";
import { usd, pct, LABEL } from "./format";
import { exitGap, coverageOf, dataLabel, ageText } from "../lib/recoverable.js";

const CONF = { high: "High", medium: "Medium", low: "Low", none: "None" };
const CONF_WHY = {
  high: "High means at least 80% is quoted and under 5% can't be verified.",
  medium: "Medium means at least half is quoted.",
  low: "Low means most of the value rests on estimates from pool size, or can't be verified.",
  none: "Nothing here could be priced.",
};

/** Wallet-level freshness, recomputed every 30 s so a cached answer shows its real age. */
function useNow() {
  // null on the server and the first client render, so server HTML and hydration match; the real clock starts after mount.
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  return now;
}

export function Freshness({ d }) {
  const now = useNow();
  if (d.source === "snapshot") return <span className="chip chip-sample">Recorded sample · {String(d.capturedAt || "").slice(0, 16).replace("T", " ")} UTC</span>;
  const at = Date.parse(d.fetchedAt || "");
  if (now == null) return <span className="chip">Checked</span>;
  if (!Number.isFinite(at)) return <span className="chip chip-cached">Cached</span>;
  const age = Math.max(0, now - at);
  return age <= 120_000 ? <span className="chip chip-live">Live · checked just now</span> : <span className="chip chip-cached">Cached · checked {ageText(age)} ago</span>;
}

export function ExitGap({ d }) {
  const g = d.exitGap || exitGap(d.holdings);
  const cov = d.coverage || coverageOf(d);
  const D = g.displayed || 0;
  const w = (x) => (D > 0 ? Math.max(0, (x / D) * 100) : 0);
  const parts = [
    ["rec", "Recoverable", g.recoverable],
    ["imp", "Less than screen price", g.split.shortfall],
    ["pool", "Estimated pool impact", g.split.poolImpact],
    ["nox", "No way out", g.split.noExit],
    ["unv", "Can't verify", g.split.unverified],
    ["unc", "Price uncertain (set aside)", g.priceUncertain || 0],
  ];
  const aria = "Of " + usd(D) + " shown, about " + usd(g.recoverable) + " is recoverable, " + usd(g.split.shortfall) + " is less than screen price on live quotes, " + usd(g.split.poolImpact) + " is estimated pool impact, " + usd(g.split.noExit) + " has no way out, " + usd(g.split.unverified) + " can't be verified" + (g.priceUncertain > 0 ? ", and " + usd(g.priceUncertain) + " is set aside because its price is disputed" : "") + ".";
  return (
    <section className="gap" aria-labelledby="gap-h">
      <div className="gap-top">
        <h2 id="gap-h" className="gap-eyebrow">Exit Gap</h2>
        <Freshness d={d} />
      </div>
      <div className="gap-figs">
        <div className="gap-main">
          <p className="gap-k">Estimated recoverable today</p>
          <p className="gap-big num">{usd(g.recoverable)}</p>
          <p className="gap-sub">What selling each token in full today would pay, by the rule below. Not a guaranteed price.</p>
        </div>
        <dl className="gap-side">
          <div><dt>Shown in wallets</dt><dd className="num">{usd(D)}</dd></div>
          <div><dt>Exit Gap</dt><dd className="num gap-neg">{g.gap >= 0.005 ? "−" + usd(g.gap) : "$0"} <span className="dd-sub">{pct(g.gapShare)} of the shown value</span></dd></div>
          {g.priceUncertain > 0.005 && <div><dt>Price uncertain</dt><dd className="num">{usd(g.priceUncertain)} <span className="dd-sub">set aside: CoinGecko prices disagree, so not counted in the Exit Gap</span></dd></div>}
          <div><dt>Exit efficiency</dt><dd className="num">{g.efficiency == null ? "Unknown" : Math.round(g.efficiency * 100) + "%"}</dd></div>
        </dl>
      </div>
      <div className="gap-bar" role="img" aria-label={aria}>
        {parts.map(([k, , v]) => v > 0 ? <span key={k} className={"seg seg-" + k} style={{ width: w(v) + "%" }} /> : null)}
      </div>
      <ul className="gap-legend">
        {parts.filter(([k, , v]) => k !== "unc" || v > 0).map(([k, label, v]) => <li key={k}><i className={"seg-" + k} aria-hidden="true" />{label} <b className="num">{usd(v)}</b></li>)}
      </ul>
      <p className="gap-risk"><b className="num">{usd(g.exposure.atRisk)}</b> ({pct(g.exposure.atRiskShare)}) sits in Narrow or Jammed tokens: {usd(g.exposure.narrow)} narrow, {usd(g.exposure.jammed)} jammed.</p>
      <p className="counts">
        <span className="tag-walk"><i />{g.counts.walk} open</span><span className="tag-squeeze"><i />{g.counts.squeeze} narrow</span><span className="tag-stuck"><i />{g.counts.stuck} jammed</span><span className="tag-unknown"><i />{g.counts.unknown} unknown</span>
      </p>
      {g.topRisks.length > 0 && (
        <div className="gap-risks">
          <h3 className="gap-h3">Biggest gaps</h3>
          <ol>
            {g.topRisks.map((r) => (
              <li key={r.address}>
                <a href={"#h-" + r.address}>{r.symbol}</a>
                <span className={"verdict tag-" + r.verdict}>{LABEL[r.verdict].split(" · ")[0]}</span>
                <span className="num gr-vals">{usd(r.value)} → {usd(r.recoverable)}</span>
                <span className="num gap-neg">−{usd(r.gap)} <span className="dd-sub">({pct(r.share)})</span></span>
                <span className="chip chip-sm">{r.basis === "quote" ? "Quote" : r.basis === "estimate" ? "Estimate" : "Unavailable"}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="gap-conf"><span className={"chip conf-" + g.confidence}>Price quote: {CONF[g.confidence]}</span> Live Jupiter quotes back {pct(g.quotedShare)} of the shown value. {CONF_WHY[g.confidence]}</p>
      <div className="gap-cover" role="note">
        <h3 className="gap-h3">What this check covered</h3>
        <ul>{cov.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      </div>
      <details className="gap-rule">
        <summary>How Egress counts recoverable value</summary>
        <ol>
          <li><b>Live quote:</b> counted at what Jupiter says selling the whole balance pays in USDC, never more than the shown value. The gap here is the <b>less than screen price</b> (CoinGecko price × balance minus the quote). This applies even to a Jammed door: its less than screen price is over 10%, but the sale still pays that much.</li>
          <li><b>Estimate:</b> with no quote, Open and Narrow doors count the <b>estimated pool impact</b> model. A Jammed door with no quote counts $0.</li>
          <li><b>No way out:</b> no sell route, an impostor ticker, a honeypot flag or a freeze on an unlisted token counts $0.</li>
          <li><b>Can't verify:</b> no liquidity figure and no quote counts $0 and is shown separately. Missing data is never treated as safe.</li>
        </ol>
        <p>Exit Gap = shown value − recoverable value − price uncertain. It splits exactly into the four parts in the bar. Tokens whose reference price is disputed keep any live-quote proceeds in recoverable; the rest of their shown value is set aside as price uncertain, so shown = recoverable + Exit Gap + price uncertain. Jupiter price impact is shown on each card next to the less than screen price, but it is not used in these totals. <a href="/methodology#exit-gap">Method</a></p>
      </details>
    </section>
  );
}

/** One line per holding: what it adds to the recoverable total, with its label and why. */
export function Counted({ h, d }) {
  const now = useNow();
  const r = h.recoverable;
  if (!r) return null;
  const l = now == null ? { key: r.basis === "quote" ? "live" : r.basis === "estimate" ? "estimate" : "unavailable", text: r.basis === "quote" ? "Quote" : r.basis === "estimate" ? "Estimate" : "Unavailable" } : dataLabel(r, d, h.quote?.at, now);
  return (
    <p className="counted"><span className={"chip chip-sm chip-" + l.key}>{l.text}</span> Counts as <b className="num">{usd(r.usd)}</b> of recoverable. <span className="counted-why">{r.text}</span></p>
  );
}
