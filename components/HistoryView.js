"use client";
/** Exit history for one token: Egress's daily snapshots (exit cost by measurement) and, separately, CoinGecko OHLCV backfill. */
import { useEffect, useState } from "react";
import { costAt, SNAP_SIZES } from "../lib/history";
import { LABEL, pct, usd } from "./format";
import { TokenWatchButton, DAILY_NOTE, ago, trendText } from "./TokenWatch";

const W = 640, H = 220, PAD = { l: 48, r: 14, t: 14, b: 30 };
const day = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const when = (t) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const SIZE = { 100: "$100", 1000: "$1k", 10000: "$10k" };

/** @param {{ snaps: any[], size: number }} p */
function CostChart({ snaps, size }) {
  const pts = snaps.map((s) => ({ at: Date.parse(s.at), ...costAt(s, size) })).filter((p) => p.kind);
  if (!pts.length) return <p className="mini-note">No recorded checks at this size yet.</p>;
  const vals = pts.flatMap((p) => [p.value, p.jpi]).filter((x) => x != null && Number.isFinite(x));
  const ymax = Math.max(0.02, ...vals.map((x) => Math.min(1, x))) * 1.15;
  const t0 = pts[0].at, t1 = pts.at(-1).at;
  const x = (t) => t1 === t0 ? (PAD.l + W - PAD.r) / 2 : PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - Math.min(v, ymax) / ymax) * (H - PAD.t - PAD.b);
  const es = pts.filter((p) => p.kind === "executionShortfall");
  const ticks = [0, ymax / 2, ymax];
  const label = "Cost of selling " + SIZE[size] + " at each daily check: " + pts.map((p) => day(p.at) + " " + (p.kind === "noRoute" ? "no route" : (p.kind === "executionShortfall" ? "less than screen price " : "estimated pool impact ") + pct(p.value))).join("; ");
  return (
    <figure className="hist-fig">
      <svg viewBox={"0 0 " + W + " " + H} role="img" aria-label={label} className="hist-svg">
        {ticks.map((v, i) => <g key={i}><line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="grid" /><text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" className="ax">{(v * 100).toFixed(v < 0.1 ? 1 : 0)}%</text></g>)}
        {es.length > 1 && <polyline className="ln-es" points={es.map((p) => x(p.at) + "," + y(p.value)).join(" ")} />}
        {pts.map((p, i) => p.jpi != null ? <rect key={"j" + i} className="pt-jpi" x={x(p.at) - 3} y={y(Math.min(1, p.jpi)) - 3} width="6" height="6" transform={"rotate(45 " + x(p.at) + " " + y(Math.min(1, p.jpi)) + ")"} /> : null)}
        {pts.map((p, i) => p.kind === "noRoute" ? <text key={i} x={x(p.at)} y={PAD.t + 10} textAnchor="middle" className="pt-nr">✕</text>
          : <circle key={i} cx={x(p.at)} cy={y(p.value)} r="5" className={p.kind === "executionShortfall" ? "pt-es" : "pt-epi"} />)}
        <text x={PAD.l} y={H - 8} className="ax">{day(t0)}</text>
        {t1 !== t0 && <text x={W - PAD.r} y={H - 8} textAnchor="end" className="ax">{day(t1)}</text>}
      </svg>
      <figcaption className="lc-key">
        <span><i className="k-dot" />Less than screen price (live Jupiter quote vs CoinGecko price × amount)</span>
        <span><i className="k-dot hollow" />Estimated pool impact (no quote)</span>
        <span><i className="k-dia" />Jupiter price impact, as reported (comparison only)</span>
        <span><i className="k-x">✕</i>No route</span>
      </figcaption>
      {pts.length === 1 && <p className="mini-note">One recorded check so far. The trend needs at least two daily checks.</p>}
    </figure>
  );
}

/** @param {{ days: any[] }} p */
function BackfillChart({ days }) {
  if (!days?.length) return <p className="mini-note">CoinGecko returned no daily candles for this token's main pool.</p>;
  const vmax = Math.max(...days.map((d) => d.vol || 0)) || 1;
  const pmax = Math.max(...days.map((d) => d.close)), pmin = Math.min(...days.map((d) => d.close));
  const bw = (W - PAD.l - PAD.r) / days.length;
  const yv = (v) => PAD.t + (1 - v / vmax) * (H - PAD.t - PAD.b);
  const yp = (v) => PAD.t + (1 - (pmax === pmin ? 0.5 : (v - pmin) / (pmax - pmin))) * (H - PAD.t - PAD.b);
  const label = "Backfill from CoinGecko OHLCV, " + days.length + " days: daily volume from " + usd(days[0].vol) + " to " + usd(days.at(-1).vol) + ", close price from " + days[0].close.toPrecision(4) + " to " + days.at(-1).close.toPrecision(4) + " dollars.";
  return (
    <figure className="hist-fig">
      <svg viewBox={"0 0 " + W + " " + H} role="img" aria-label={label} className="hist-svg">
        <text x={PAD.l - 6} y={PAD.t + 8} textAnchor="end" className="ax">{usd(vmax)}</text>
        {days.map((d, i) => <rect key={i} className="bar-vol" x={PAD.l + i * bw + 1} width={Math.max(1, bw - 2)} y={yv(d.vol || 0)} height={H - PAD.b - yv(d.vol || 0)} />)}
        <polyline className="ln-price" points={days.map((d, i) => (PAD.l + i * bw + bw / 2) + "," + yp(d.close)).join(" ")} />
        <text x={PAD.l} y={H - 8} className="ax">{day(days[0].t)}</text>
        <text x={W - PAD.r} y={H - 8} textAnchor="end" className="ax">{day(days.at(-1).t)}</text>
      </svg>
      <figcaption className="lc-key"><span><i className="k-bar" />Daily trading volume</span><span><i className="k-line" />Close price</span></figcaption>
    </figure>
  );
}

/** @param {{ mint: string }} props */
export function HistoryView({ mint }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [size, setSize] = useState(1000);
  useEffect(() => {
    fetch("/api/history?mint=" + mint, { cache: "no-store" }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Couldn't load history."); setD(j); }).catch((e) => setErr(String(e.message || e)));
  }, [mint]);
  if (err) return <p className="status err" role="alert">{err}</p>;
  if (!d) return <p className="mini-note" role="status">Loading exit history…</p>;
  const snaps = d.snapshots || [], latest = snaps.at(-1);
  const t = d.trends?.[size];
  return (
    <div className="hist">
      <div className="hist-head">
        <h1>{d.symbol || "Token"} exit history</h1>
        <p className="mono mini">{mint}</p>
        <p className="mini-note">{DAILY_NOTE} Last checked {ago(d.lastChecked)}{d.lastChecked ? " (" + when(d.lastChecked) + ")" : ""}.</p>
        <TokenWatchButton mint={mint} symbol={d.symbol} />
        <p><a href={"/check/" + mint}>Check this token now</a></p>
      </div>
      {d.storage === "unavailable" && <p className="status err" role="alert">Recorded history is unavailable right now. The backfill below still loads.</p>}
      <section aria-labelledby="h-rec">
        <h2 id="h-rec">Is the exit getting easier or harder?</h2>
        <p className="mini-note">Recorded by Egress: one snapshot per daily check, {snaps.length} so far{snaps[0] ? ", since " + day(snaps[0].at) : ""}. Each point keeps its measurement name; trends only compare like with like.</p>
        {latest && <p>Latest verdict for a $1,000 sale: <b className={"t-" + latest.verdict}>{LABEL[latest.verdict]}</b>{latest.verdictMeasure && latest.verdictMeasure !== "flag" ? " · driven by the " + (latest.verdictMeasure === "executionShortfall" ? "less than screen price" : "estimated pool impact") : latest.verdictMeasure === "flag" ? " · driven by a red flag" : ""}</p>}
        <div className="seg-tabs" role="group" aria-label="Sale size">{SNAP_SIZES.map((u) => <button key={u} className={"btn sm " + (u === size ? "primary" : "ghost")} aria-pressed={u === size} onClick={() => setSize(u)}>Sell {SIZE[u]}</button>)}</div>
        {t && <p className={"tw-trend t-" + t.direction}><b>{trendText(t).replace("for a $1,000 sale", "for a " + SIZE[size] + " sale")}</b></p>}
        <CostChart snaps={snaps} size={size} />
        {snaps.length > 0 && <details className="mini"><summary>Show the recorded numbers</summary>
          <table className="t"><thead><tr><th scope="col">Checked</th><th scope="col">Verdict</th>{SNAP_SIZES.map((u) => <th key={u} scope="col">Sell {SIZE[u]}</th>)}<th scope="col">Liquidity</th></tr></thead>
            <tbody>{snaps.slice().reverse().map((s) => <tr key={s.id}><td>{when(s.at)}{s.source === "first-watch" ? " (first watch)" : ""}</td><td className={"t-" + s.verdict}>{LABEL[s.verdict]}</td>
              {SNAP_SIZES.map((u) => { const c = costAt(s, u); return <td key={u} className="num">{c.kind === "executionShortfall" ? <>Less than screen price {pct(c.value)}{c.jpi != null && <span className="dd-sub">Jupiter price impact {pct(c.jpi)}</span>}</> : c.kind === "estimatedPoolImpact" ? "Estimated pool impact " + pct(c.value) : c.kind === "noRoute" ? "No route" : "Unknown"}</td>; })}
              <td className="num">{usd(s.reserve)}</td></tr>)}</tbody></table>
        </details>}
        {d.changes?.length > 0 ? <><h3>Verdict changes</h3><ul>{d.changes.map((c, i) => <li key={i}>{when(c.at)}: {LABEL[c.from]} → {LABEL[c.to]}</li>)}</ul></> : <p className="mini-note">No verdict changes recorded yet.</p>}
      </section>
      <section aria-labelledby="h-bf">
        <h2 id="h-bf">Trading activity (backfill)</h2>
        <p className="mini-note"><b>Backfill, not Egress snapshots.</b> Past daily volume and price for the main pool{d.backfill?.pool ? " (" + d.backfill.pool + ")" : ""} from CoinGecko onchain OHLCV. This is trading activity, not exit cost: falling volume alone doesn't mean the exit got harder.</p>
        <BackfillChart days={d.backfill?.days || []} />
      </section>
      <p className="mini-note">Data by CoinGecko API. Sell quotes by Jupiter (read-only). Snapshots stored by Egress: token address, time and what the check found; nothing about visitors.</p>
    </div>
  );
}
