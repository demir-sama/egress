"use client";
/** Sell simulator: what selling $100 to $10,000 (and your own amount) would return now, with a recovery-vs-size chart. */
import { useEffect, useState } from "react";
import { usd, pct } from "./format";
import { dataLabel } from "../lib/recoverable.js";
import { entryResult } from "../lib/ladder.js";

const W = 600, H = 220, PADL = 48, PADR = 16, PADT = 14, PADB = 34;
const short1 = (x) => String(Math.round(x * 10) / 10);
const tick = (n) => (n >= 1e6 ? "$" + short1(n / 1e6) + "M" : n >= 1000 ? "$" + (n >= 1e4 ? Math.round(n / 1000) : short1(n / 1000)) + "k" : "$" + Math.round(n));

function label(r, d, now) {
  if (d.source === "snapshot") return { key: "sample", text: "Recorded sample" };
  if (r.basis === "quote") return dataLabel({ basis: "quote" }, d, r.at, now);
  if (r.basis === "noroute") return { key: "noroute", text: "No route" };
  if (r.basis === "estimate") return { key: "estimate", text: r.why === "rate_limited" || r.why === "skipped" ? "Estimate · Jupiter busy" : "Estimate" };
  return { key: "unavailable", text: "Unavailable" };
}

/** Recovery (%) against sale size, log scale. Solid dots are live quotes, hollow dots estimates, crosses "no route". */
export function Chart({ d }) {
  const rows = d.rows.filter((r) => r.efficiency != null);
  if (rows.length < 2) return null;
  const xs = d.rows.map((r) => r.usd);
  const lo = Math.log10(Math.min(...xs)), hi = Math.log10(Math.max(...xs));
  const effs = [...rows.map((r) => r.efficiency), ...d.scenarios.flatMap((s) => s.points.map((p) => p.efficiency))];
  const yMin = Math.max(0, Math.floor((Math.min(...effs) * 100 - 1) / 5) * 5) / 100;
  const X = (u) => PADL + ((Math.log10(u) - lo) / (hi - lo || 1)) * (W - PADL - PADR);
  const Y = (e) => PADT + ((1 - Math.min(1, e)) / (1 - yMin || 1)) * (H - PADT - PADB);
  const path = (pts) => pts.map((p, i) => (i ? "L" : "M") + X(p.usd).toFixed(1) + " " + Y(p.efficiency).toFixed(1)).join(" ");
  const yt = [yMin, (1 + yMin) / 2, 1];
  const aria = "Share of value you'd get back at each sale size: " + rows.map((r) => tick(r.usd) + " " + pct(r.efficiency)).join(", ") + ".";
  return (
    <svg className="ladder-chart" viewBox={"0 0 " + W + " " + H} role="img" aria-label={aria}>
      {yt.map((t) => <g key={t}><line x1={PADL} x2={W - PADR} y1={Y(t)} y2={Y(t)} className="lc-grid" /><text x={PADL - 8} y={Y(t) + 4} className="lc-ax" textAnchor="end">{Math.round(t * 100)}%</text></g>)}
      {xs.map((u) => <text key={u} x={X(u)} y={H - 10} className="lc-ax" textAnchor="middle">{tick(u)}</text>)}
      {d.scenarios.map((s) => <path key={s.key} d={path(s.points)} className={"lc-scn lc-" + s.key} />)}
      <path d={path(rows)} className="lc-line" />
      {d.rows.map((r) => r.basis === "noroute"
        ? <path key={r.usd} d={"M" + (X(r.usd) - 5) + " " + (Y(0) - 5) + "l10 10m0 -10l-10 10"} className="lc-x" />
        : r.efficiency != null && <circle key={r.usd} cx={X(r.usd)} cy={Y(r.efficiency)} r="5" className={r.basis === "quote" ? "lc-dot" : "lc-dot hollow"} />)}
    </svg>
  );
}

/**
 * @param {{ token: string, custom?: number, auto?: boolean, what?: string }} p  what: "your buy" | "your whole balance"
 */
export function Ladder({ token, custom, auto = true, what = "your amount", initial = null }) {
  // initial: the same simulator rows the check page already priced, so the headline and the simulator share one set of quotes.
  const [d, setD] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState(custom ? String(Math.round(custom * 100) / 100) : "");
  const [entry, setEntry] = useState("");
  const [started, setStarted] = useState(auto);
  const [now, setNow] = useState(0);

  async function load(c) {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/ladder?token=" + encodeURIComponent(token) + (c ? "&custom=" + c : ""));
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.error) setErr(j?.error || "The sell simulator couldn't load. Try again.");
      else { setD(j); setNow(Date.now()); }
    } catch { setErr("The sell simulator couldn't load. Check your connection and try again."); }
    setBusy(false);
  }
  useEffect(() => { if (started && !initial) load(custom ? Math.min(1e7, Math.round(custom * 100) / 100) : null); /* eslint-disable-next-line */ }, [started, token]);

  if (!started) return <div className="ladder"><button type="button" className="btn outline sm" onClick={() => setStarted(true)}>Simulate selling $100 to $10,000</button></div>;
  if (!d) return <div className="ladder" aria-busy={busy}><h3 className="ladder-h">What you'd get back at each size</h3>{err ? <p className="pb-err" role="alert">{err} <button className="btn ghost sm" onClick={() => load(null)}>Try again</button></p> : <p className="mini-note">Asking Jupiter for sell quotes…</p>}</div>;

  const cRow = d.custom ? d.rows.find((r) => r.usd === d.custom) : null;
  const tokens = cRow && d.price ? cRow.usd / d.price : null;
  const ent = cRow ? entryResult(Number(String(entry).replace(/[$,\s]/g, "")), tokens, cRow.receive) : null;
  const anyCap = d.rows.some((r) => r.notes?.includes("impact100"));
  const anyReal = d.rows.some((r) => r.notes?.includes("impact100-real"));
  const anyAbove = d.rows.some((r) => r.notes?.includes("above"));
  return (
    <section className="ladder" aria-labelledby={"ld-" + d.mint.slice(0, 6)}>
      <h3 className="ladder-h" id={"ld-" + d.mint.slice(0, 6)}>What you'd get back at each size</h3>
      <p className="ladder-sum">{d.summary.line}{d.summary.easyUpTo ? " Up to " + usd(d.summary.easyUpTo) + " sells for under a 2% loss." : d.rows.some((r) => r.efficiency != null) ? " Even $100 loses 2% or more." : ""}</p>
      <Chart d={d} />
      <p className="lc-key"><span><i className="k-dot" />Live quote (less than screen price)</span><span><i className="k-dot hollow" />Estimate (estimated pool impact)</span><span><i className="k-x">×</i>No route</span>{d.scenarios.length > 0 && <span><i className="k-scn" />Hypothetical: less money in its pools</span>}</p>
      <table className="ladder-t">
        <caption className="sr-only">Sell simulator for {d.symbol}</caption>
        <thead><tr><th scope="col">Sell</th><th scope="col">You'd get</th><th scope="col">Cost of the sale</th><th scope="col">Source</th></tr></thead>
        <tbody>
          {d.rows.map((r) => { const l = label(r, d, now); return (
            <tr key={r.usd} className={r.usd === d.custom ? "is-custom" : ""}>
              <th scope="row" className="num">{usd(r.usd)}{r.usd === d.custom ? <span className="dd-sub">{custom && Math.abs(d.custom - Math.round(custom * 100) / 100) < 0.005 ? what : "your amount"}</span> : null}</th>
              <td className="num">{r.receive == null ? "Unknown" : "about " + usd(Math.round(r.receive * 100) / 100)}{r.notes?.length ? <sup>*</sup> : null}</td>
              <td className="num">{r.executionShortfall ? <>Less than screen price {r.executionShortfall.pct >= 0 ? pct(r.executionShortfall.pct) : "−" + pct(-r.executionShortfall.pct)}{r.jupiterPriceImpact != null && <span className="dd-sub">Jupiter price impact {pct(r.jupiterPriceImpact)}</span>}</> : r.basis === "estimate" ? <>Estimated pool impact {pct(r.estimatedPoolImpact)}</> : r.basis === "noroute" ? "No route" : "Unknown"}</td>
              <td><span className={"chip chip-sm chip-" + l.key}>{l.text}</span></td>
            </tr>); })}
        </tbody>
      </table>
      {anyCap && <p className="mini-note">* Jupiter reported 100% price impact for this size. Jupiter caps that figure, and it often appears when its own reference price for a thin token is far from CoinGecko's. Egress shows the Jupiter price impact as reported, but measures the cost as less than screen price: what the quote actually pays in USDC against CoinGecko's price.</p>}
      {anyReal && <p className="mini-note">* Jupiter reported 100% price impact here, and its quote pays under 10% of the value shown. Jupiter caps the figure at 100%, but in this case it is close to the truth: a sale this size returns almost nothing. Egress shows what the quote actually pays.</p>}
      {anyAbove && <p className="mini-note">* The quote pays more than CoinGecko's price, which means the two prices disagree right now. Egress counts no more than the price shown.</p>}
      {d.rateLimited && <p className="mini-note">Jupiter's free quote service asked us to slow down, so some sizes use an estimate from pool size instead.</p>}
      {d.priceSource === "pool" && <p className="mini-note">CoinGecko shows no token-level price, so sizes are measured at the price in its deepest pool{d.pricePool ? " (" + d.pricePool + ")" : ""}.</p>}
      {d.source === "snapshot" && <p className="mini-note">Live data was unavailable, so this uses the recorded sample. It is not today's price.</p>}
      <form className="ladder-form" onSubmit={(e) => { e.preventDefault(); const n = Number(String(mine).replace(/[$,\s]/g, "")); if (n >= 1 && n <= 1e7) load(Math.round(n * 100) / 100); else setErr("Enter an amount between $1 and $10,000,000."); }}>
        <label htmlFor={"lm-" + d.mint.slice(0, 6)}>Try your own amount</label>
        <span className="usd-in sm"><span aria-hidden="true">$</span><input id={"lm-" + d.mint.slice(0, 6)} inputMode="decimal" value={mine} onChange={(e) => setMine(e.target.value)} placeholder="2500" /></span>
        <button className="btn outline sm" disabled={busy}>{busy ? "Checking…" : "Check this size"}</button>
      </form>
      {err && <p className="pb-err" role="alert">{err}</p>}
      <details className="ladder-what">
        <summary>What if… (hypothetical)</summary>
        {d.scenarios.length > 0 && <p>The dashed lines show the estimate if the money in its pools fell 25% or 50%. This is pool-size maths on a made-up drop, not a forecast.</p>}
        {cRow && d.price ? (
          <>
            <label htmlFor={"le-" + d.mint.slice(0, 6)}>Price you paid per token (optional)</label>
            <span className="usd-in sm"><span aria-hidden="true">$</span><input id={"le-" + d.mint.slice(0, 6)} inputMode="decimal" value={entry} onChange={(e) => setEntry(e.target.value)} placeholder={String(d.price)} /></span>
            {ent && <p role="status">If you paid {usd(Number(String(entry).replace(/[$,\s]/g, "")))} per token, the {usd(cRow.usd)} position cost about <b>{usd(ent.cost)}</b>. Selling it now would return about <b>{usd(ent.receive)}</b>, a {ent.pnl >= 0 ? "gain" : "loss"} of <b>{usd(Math.abs(ent.pnl))}</b> ({pct(Math.abs(ent.pnlPct))}) after exit costs. This uses your number, not market data.</p>}
          </>
        ) : <p>Enter your own amount above to compare it with a price you paid.</p>}
      </details>
      <p className="mini-note">Less than screen price = CoinGecko price × amount minus the quote's USDC proceeds. Jupiter price impact is Jupiter's own figure for the swap, shown for comparison. Estimated pool impact is the pool-size model, used only when no quote came back. Read-only quotes from Jupiter for selling into USDC, asked two at a time and kept for 60 seconds. Price and pool size by CoinGecko (Data by CoinGecko API). Not a guaranteed price.</p>
    </section>
  );
}
