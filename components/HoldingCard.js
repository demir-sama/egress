"use client";
/** Presentation: one holding as a floor-plan door, with an expandable evidence panel. */
import { useEffect, useState } from "react";
import { usd, pct, LABEL, short, PLAIN, FLAG_PLAIN } from "./format";
import { LABELS, sellBasisLabel } from "../lib/labels.js";
import { plainReason, nextStep } from "../lib/plain.js";
import { Counted } from "./ExitGap";
import { Ladder } from "./Ladder";
import { tokenNextStep, tokenSafeSellWhy } from "../lib/token-safe-sell.js";
import { TokenWatchButton } from "./TokenWatch";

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
  const chain = h.holders.source === "solana";
  const parts = chain
    ? [["Top 10 accounts", h.holders.top10, "#FF5A4E"], ["Next 10", h.holders.next10, "#FFB547"], ["Everyone else", h.holders.rest, "#2E3D35"]]
    : [["Top 10 wallets", h.holders.top10, "#FF5A4E"], ["Next 10", h.holders.next10, "#FFB547"], ["Next 20", h.holders.next20, "#C9D6CD"], ["Everyone else", h.holders.rest, "#2E3D35"]];
  return (
    <div className="holders">
      <div className="mini-k">Who holds it</div>
      <p className="plain">If a few wallets hold most of it, one of them selling can drop the price fast.</p>
      <div className="bar" role="img" aria-label={"Top 10 wallets hold " + h.holders.top10.toFixed(0) + "% of supply"}>
        {parts.map(([k, v, col]) => <span key={k} style={{ width: Math.max(0, v) + "%", background: col }} />)}
      </div>
      <div className="bar-legend">{parts.map(([k, v, col]) => <span key={k}><i style={{ background: col }} />{k} {v.toFixed(0)}%</span>)}</div>
      {chain && <div className="mini-note">Source: Solana on-chain (CoinGecko had no holder split). The 20 largest token accounts and the total supply, read directly; pools and exchanges count as accounts.</div>}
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
    <>
    <Trend tr={t.trend} />
    <div className="trades">
      <div className="mini-k">Recent sells{t.source === "snapshot" ? " · recorded" : ""}</div>
      {t.sells > 0 && <div className="trade-row"><span>Largest single sell</span><b>{usd(t.largestSell)}</b></div>}
      {t.sells > 0 && <div className="trade-row"><span>Typical sell</span><b>{usd(t.medianSell)}</b></div>}
      <div className="mini-note">{t.note} Based on the last {t.count} trades{t.spanHours != null ? " over " + (t.spanHours < 1 / 60 ? Math.max(1, Math.round(t.spanHours * 3600)) + " s" : t.spanHours < 1 ? Math.round(t.spanHours * 60) + " min" : t.spanHours.toFixed(1) + " h") : ""}.</div>
    </div>
    </>
  );
}

/** Two-week trading activity of the main pool (CoinGecko onchain OHLCV). Activity, not exit cost: see the exit history for that. */
export function Trend({ tr }) {
  if (!tr) return null;
  const max = Math.max(...tr.days.map((d) => d.vol || 0), 1);
  const ch = tr.volChange;
  const dir = ch == null ? "" : Math.abs(ch) < 0.1 ? "about the same as" : ch < 0 ? Math.round(-ch * 100) + "% less than" : Math.round(ch * 100) + "% more than";
  return (
    <div className="trend">
      <div className="mini-k">Trading activity, last two weeks{tr.pool ? " · " + tr.pool : ""}</div>
      <p className="trend-line">
        Last 7 days: about <b>{usd(tr.lastVol)}</b> traded a day{dir ? <>, {ch != null && ch <= -0.1 ? <b className="t-down">{dir}</b> : dir} the week before</> : ""}.
        {tr.priceChange != null && <> Price {tr.priceChange >= 0 ? "up" : "down"} {pct(Math.abs(tr.priceChange))} in 7 days.</>}
      </p>
      <div className="spark" role="img" aria-label={"Daily trading volume for the last " + tr.days.length + " days"}>
        {tr.days.map((d, k) => <span key={d.t} className={k >= tr.days.length - 7 ? "now" : ""} style={{ height: Math.max(3, Math.round((d.vol / max) * 100)) + "%" }} title={new Date(d.t * 1000).toISOString().slice(0, 10) + ": " + usd(d.vol)} />)}
      </div>
      <p className="plain">Less trading means fewer buyers when you want out. Daily volume from CoinGecko's onchain data (Data by CoinGecko API).</p>
    </div>
  );
}

const DRIVES = <span className="chip chip-sm chip-live">Drives the verdict</span>;

/** The three measurements, never mixed: execution shortfall, Jupiter price impact, estimated pool impact. */
export function Measures({ h, disputed = false }) {
  const m = h.measures;
  if (!m) return null;
  const es = m.executionShortfall;
  return (
    <>
      <div><dt>Less than screen price<span className="dd-sub">{m.reference} minus the live quote</span></dt><dd>{es && m.uncertain ? <><b>Uncertain</b>{m.verdictMeasure === "executionShortfall" && DRIVES}<span className="dd-sub">CoinGecko's prices for it disagree, so this isn't shown as a firm dollar figure. The quote itself pays {usd(es.proceedsUsd)}.</span></> : es ? <>{es.usd >= 0 ? usd(es.usd) : "−" + usd(-es.usd)} <b>({es.pct >= 0 ? pct(es.pct) : "−" + pct(-es.pct)})</b>{m.verdictMeasure === "executionShortfall" && DRIVES}{es.usd < 0 && <span className="dd-sub">The quote pays more than CoinGecko's price.</span>}</> : <span className="dd-sub">No live quote</span>}</dd></div>
      <div><dt>Jupiter price impact<span className="dd-sub">as Jupiter reports it for this swap</span></dt><dd>{m.jupiterPriceImpact != null ? <>{pct(m.jupiterPriceImpact)}{m.jupiterPriceImpact >= 0.99 && <span className="dd-sub">Jupiter caps this figure at 100%.</span>}<span className="dd-sub">Shown for comparison; not used for the verdict.</span></> : <span className="dd-sub">Not reported</span>}</dd></div>
      {!disputed && <div><dt>Estimated pool impact<span className="dd-sub">model from pool size, used only without a live quote</span></dt><dd>{m.estimatedPoolImpact ? <>{pct(m.estimatedPoolImpact.pct)}{m.verdictMeasure === "estimatedPoolImpact" && DRIVES}</> : <span className="dd-sub">No liquidity figure</span>}</dd></div>}
    </>
  );
}

const RESULT = { red: "Blocks", amber: "Warns", info: "Context", pass: "Pass", missing: "Missing" };

/** Evidence table: every signal with its value, threshold, source and result. Missing data is never a pass. */
export function Evidence({ h, disputed = false }) {
  let rows = h.evidence || [];
  if (disputed) rows = rows.filter((r) => r.id !== "cost" && !/shortfall|pool impact|sellable|safe sell/i.test(r.signal + " " + r.value + " " + (r.note || "")));
  if (!rows.length) return null;
  return (
    <section className="evidence" aria-label={"Evidence for " + h.symbol}>
      <div className="mini-k">Evidence for this verdict</div>
      <ul className="ev-list">
        {rows.map((r) => (
          <li key={r.id} className={"ev ev-" + r.result + (r.drives ? " ev-drives" : "")}>
            <div className="ev-top"><b>{r.signal}</b><span className={"ev-chip ev-chip-" + r.result}>{RESULT[r.result]}</span>{r.drives && <span className="chip chip-sm chip-live">Decides the verdict</span>}</div>
            <div className="ev-val num">{r.value}</div>
            <div className="ev-meta"><span>Threshold: {r.threshold}</span><span>Source: {r.source}</span>{r.link && <a href={r.link.href} target="_blank" rel="noreferrer">{r.link.label} on Solscan</a>}</div>
            {r.note && <p className="ev-note">{r.note}</p>}
          </li>
        ))}
      </ul>
      <p className="mini-note">"Missing" means the data didn't come back; it is never counted as safe. Thin liquidity makes a token hard to sell; it is not, on its own, a sign of fraud.</p>
    </section>
  );
}

const CROWD_NAME = { packed: "Many traders", party: "Few traders", empty: "Almost no trading" };

/** Estimate vs live quote. */
function QuoteCompare({ h }) {
  const q = h.quote;
  const quoted = h.est.basis === "quote";
  return (
    <div className="compare">
      <div className="mini-k">Two ways to price a sale</div>
      <div className="cmp-grid">
        <div><span className="k">Estimated pool impact (model from pool size)</span><b className="num">{h.reserveKnown || h.tokenType === "native" ? usd(h.est.model.receive) : "Unknown"}</b><span className="sub">{h.reserveKnown || h.tokenType === "native" ? "estimated pool impact " + pct(h.est.model.slip) : "no liquidity data"}</span></div>
        <div><span className="k">Live quote from Jupiter, paid in USDC (a $1 coin)</span>{quoted ? <><b className="num">{usd(q.outUsd)}</b><span className="sub">{q.self ? "already USDC" : "less than screen price " + pct(h.est.slip) + (h.measures?.jupiterPriceImpact != null ? " · Jupiter price impact " + pct(h.measures.jupiterPriceImpact) : "")}{q.route && !q.self ? " · via " + q.route : ""}</span></> : <><b>Estimate only</b><span className="sub">{q && !q.ok ? (q.reason === "no_route" ? "Jupiter found no route to USDC" : q.reason === "rate_limited" ? "quote service busy, try again shortly" : "quote unavailable right now") : "quotes run for the 10 largest holdings"}</span></>}</div>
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
      <div className="mini-k">Who is trading it (Crowd check){c.pool?.name ? " · " + c.pool.name : ""}</div>
      <p className="headcount"><span className={"cv cv-" + c.verdict}>{CROWD_NAME[c.verdict]}</span> {c.headline}</p>
      {c.trades > 0 && (
        <dl className="crowd-stats">
          <div><dt>Trades in 24 hours{c.capped ? " (newest 300)" : ""}</dt><dd>{c.trades} by {c.wallets} wallet{c.wallets === 1 ? "" : "s"}</dd></div>
          <div><dt>Made by the 5 busiest wallets</dt><dd>{Math.round(c.top5Share * 100)}% of the trading</dd></div>
          <div><dt>Wallets that both bought and sold</dt><dd>{c.bothSides}</dd></div>
        </dl>
      )}
      {c.dots.length > 0 && (
        <>
          <ul className="floor" aria-label={"One dot per wallet: " + c.wallets + " wallets, bigger dot means more trading"}>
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
      <p className="mini-note">Many traders: 25 or more wallets in the last 24 hours, and the 5 busiest made under 70% of the trading. Few traders: under 25 wallets, or the 5 busiest made 70% or more. Almost no trading: under 10 trades or under 5 wallets. Fewer traders means fewer people to sell to. It is not proof of anything bad.</p>
    </div>
  );
}

export function DataBadge() {
  return <p className="data-badge">Data by CoinGecko API</p>;
}

export function HoldingCard({ h, d, i, defaultOpen, noLadder, safeSell: tokenSafe = null, disputed = false }) {
  const [openPanel, setOpenPanel] = useState(Boolean(defaultOpen));
  const panel = "why-" + (h.address || "x").slice(0, 8) + "-" + i;
  return (
    <article id={"h-" + h.address} className={"card v-" + h.verdict} style={{ animationDelay: Math.min(i, 12) * 60 + "ms" }}>
      <div className="card-main">
        <Door verdict={h.verdict} open={h.est.openFraction} delay={Math.min(i, 12) * 90} />
        <div className="card-body">
          <div className="row"><span className="sym">{h.symbol}</span>{!disputed && <span className="val">{usd(h.value)}</span>}</div>
          {h.name && h.name.toLowerCase() !== h.symbol.toLowerCase() && <div className="tok-name">{h.name}</div>}
          <div className="tags"><span className={"verdict tag-" + h.verdict}>{LABEL[h.verdict]}</span></div>
          <p className="reason">{plainReason(h)}</p>
          <p className="next"><b>Next step:</b> {disputed ? "Price data conflicts, so other sizes can't be estimated." : (tokenSafe ? tokenNextStep(h, tokenSafe) : nextStep(h))}</p>
          <Counted h={h} d={d} />
          <button type="button" className="why" onClick={() => setOpenPanel(!openPanel)} aria-expanded={openPanel} aria-controls={panel}>Why?<span aria-hidden="true" className="chev" /></button>
        </div>
      </div>
      {openPanel && (
        <div className="detail" id={panel}>
          <p className="basis-line"><span className={"basis" + (h.est.basis === "quote" ? " live" : "")}>{h.est.basis === "quote" ? "Live quote" : "Estimate only"}</span> <span className="mini-note">{h.est.basis === "quote" ? "Jupiter was asked what selling the whole balance would return." : "Worked out from the size of its trading pools. No live quote."}</span></p>
          <dl className="stats">
            <div><dt>If you sold it all now</dt><dd>{h.verdict === "unknown" ? "Unknown" : <>about <b>{usd(h.est.receive)}</b><span className="dd-sub">{h.est.basis === "quote" ? "live quote" : "estimate"}</span></>}</dd></div>
            <Measures h={h} disputed={disputed} />
            {!disputed && (tokenSafe ? (() => { const w = tokenSafeSellWhy(tokenSafe); return <div><dt>{w.heading}</dt><dd>{w.amount === "Unknown" ? "Unknown" : <><b>{w.amount}</b> <span className="chip chip-sm">{w.label}</span></>}{w.evidence && <span className="dd-sub">{w.evidence} <span className="chip chip-sm">{LABELS.estimateFromPool}</span></span>}</dd></div>; })() : h.safeSell && h.safeSell.basis === "quote" ? <div><dt>Most you can sell at once with under a 2% loss</dt><dd>{h.safeSell.usd == null ? <b>Under {usd(h.safeSell.below)}</b> : <b>{h.safeSell.atLeast ? "At least " : "Up to "}{usd(h.safeSell.usd)}</b>} <span className="chip chip-sm">{sellBasisLabel("quote")}</span><span className="dd-sub">Live Jupiter sell quotes at $100 to $10,000. Pool-size estimate: {h.est.sellableAt2 >= h.value ? "all of it" : "about " + usd(h.est.sellableAt2)} <span className="chip chip-sm">{sellBasisLabel("estimate")}</span></span></dd></div> : <div><dt>Most you can sell at once with under 2% estimated pool impact</dt><dd>{h.verdict === "unknown" ? "Unknown" : <>{h.est.sellableAt2 >= h.value ? "All of it" : <b>{usd(h.est.sellableAt2)}</b>} <span className="chip chip-sm">{sellBasisLabel(h.sellableBasis)}</span></>}</dd></div>)}
            {disputed && <div><dt>Other sizes</dt><dd>Price data conflicts, so other sizes can't be estimated.</dd></div>}
            <div><dt>{LABELS.tokenLiquidity}</dt><dd>{h.reserveKnown || h.tokenType === "native" ? usd(h.reserve) : "Unknown"}<span className="dd-sub">{LABELS.tokenLiquidityNote}</span></dd></div>
            {h.ageDays != null && <div><dt>Trading since</dt><dd>{h.ageDays < 1 ? "less than a day" : Math.round(h.ageDays) + " days ago"}</dd></div>}
          </dl>
          <p className="plain">{PLAIN.impact}</p>
          {!disputed && <QuoteCompare h={h} />}
          {h.tokenType !== "native" && <TokenWatchButton mint={h.address} symbol={h.symbol} />}
          {!noLadder && h.priceUsd > 0 && <Ladder token={h.tokenType === "native" ? "SOL" : h.address} custom={Math.min(1e7, h.value)} auto={false} what="your whole balance" />}
          <Evidence h={h} disputed={disputed} />
          <Crowd h={h} />
          <Holders h={h} />
          <Trades h={h} />
          {h.flags.length > 0 && <ul className="flags">{h.flags.map((f, k) => <li key={k} className={"flag-" + f.level}>{f.text}{FLAG_PLAIN[f.code] && <span className="plain">{FLAG_PLAIN[f.code]}</span>}</li>)}</ul>}
          {h.pools.length > 0 && (
            <table className="pools"><caption className="mini-k">Where it trades</caption><thead><tr><th>Pool</th><th>Exchange</th><th>{LABELS.poolTotal}</th></tr></thead>
              <tbody>{h.pools.slice(0, 4).map((p) => <tr key={p.address}><td><a href={"https://www.geckoterminal.com/solana/pools/" + p.address} target="_blank" rel="noreferrer">{p.name}</a> · <a className="mini" href={"https://solscan.io/account/" + p.address} target="_blank" rel="noreferrer" aria-label={"View pool " + p.name + " on Solscan"}>Solscan</a></td><td>{p.dex}</td><td>{usd(p.reserveUsd)}</td></tr>)}</tbody></table>
          )}
          {h.pools.length > 0 && <p className="mini-note pool-note">{LABELS.poolTableNote}</p>}
          {h.locksChecked && h.safety?.status === "incomplete" && <p className="mini-note">Safety checks: Incomplete. No data came back for its {h.safety.missing.join(" and ")} (from CoinGecko{h.safety.missing.some((m) => /authority/.test(m)) ? " or a direct Solana read" : ""}), so Egress can't say whether that is safe. Missing is never counted as safe.</p>}
          {!h.locksChecked && <p className="mini-note">Safety checks (freeze, new supply, holders) run for the largest tokens only. This one was judged on pool size alone.</p>}
          <p className="mint">Token address <code>{h.address}</code>{h.tokenType !== "native" && <> · <a href={"https://solscan.io/token/" + h.address} target="_blank" rel="noreferrer">View on Solscan</a></>}</p>
          {!noLadder && <DataBadge />}
        </div>
      )}
    </article>
  );
}
