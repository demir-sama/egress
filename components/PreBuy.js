"use client";
/** Check before you buy: the form (home and /check pages) and the answer. */
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HoldingCard, Trend, DataBadge } from "./HoldingCard";
import { Useful } from "./Results";
import { Ladder } from "./Ladder";
import { TokenWatchButton } from "./TokenWatch";
import { usd, pct, whenLabel, agoLabel } from "./format";
import { LABELS, sellBasisLabel, priceQuoteLabel, safetyLabel } from "../lib/labels.js";
import { tokenSafeSell, tokenSafeSellSummary } from "../lib/token-safe-sell.js";

const LIGHT = {
  green: { label: "Green · easy way out", door: "walk" },
  amber: { label: "Amber · costly way out", door: "squeeze" },
  red: { label: "Red · hard to get out", door: "stuck" },
  grey: { label: "Grey · can't tell", door: "unknown" },
};

/** @param {{ token?: string, amount?: string|number, compact?: boolean }} p */
export function PreBuyForm({ token = "", amount = "500", compact = false }) {
  const router = useRouter();
  const [q, setQ] = useState(token);
  const [amt, setAmt] = useState(String(amount));
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  function go(e) {
    e.preventDefault();
    const t = q.trim().replace(/^\$/, "");
    const n = Number(amt.replace(/[$,\s]/g, ""));
    if (!t) return setErr("Type a token name, symbol or address.");
    if (!(n >= 1 && n <= 10_000_000)) return setErr("Enter an amount between $1 and $10,000,000.");
    setErr("");
    start(() => router.push("/check/" + encodeURIComponent(t) + "?amount=" + n));
  }
  return (
    <form className={"ask pb-form" + (compact ? " compact" : "")} onSubmit={go} aria-describedby={err ? "pb-err" : undefined}>
      <div className="pb-field pb-token">
        <label htmlFor="buy-token">Token</label>
        <input id="buy-token" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, symbol or address, e.g. BONK" spellCheck={false} autoComplete="off" maxLength={64} />
      </div>
      <div className="pb-field pb-amt">
        <label htmlFor="buy-usd">You'd spend</label>
        <span className="usd-in"><span aria-hidden="true">$</span><input id="buy-usd" inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.,]/g, ""))} /></span>
      </div>
      <button className="btn primary pb-go" type="submit" disabled={pending}>{pending ? "Checking…" : "Check the exit"}</button>
      {err && <p className="status err pb-err" id="pb-err" role="alert">{err}</p>}
    </form>
  );
}

function CopyLink({ href }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(new URL(href, window.location.origin).toString()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }
  return <button type="button" className="btn outline sm" onClick={copy}>{copied ? "Link copied" : "Copy link to this check"}</button>;
}

/** The answer. @param {{ r: any, share: string }} p */
export function PreBuyResult({ r, share }) {
  const L = LIGHT[r.light] || LIGHT.grey;
  // Disputed reference price: never present it as the "on screen" price or a % loss against it.
  const disputed = Boolean(r.holding?.refPrice?.uncertain);
  const rt = r.roundTrip;
  // Times are shown in the reader's own zone, so they render after mount (the server runs in UTC; this avoids a hydration mismatch).
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => { setMounted(true); setNow(Date.now()); }, []);
  const when = mounted ? whenLabel(r.fetchedAt) : "";
  const basis = r.source === "snapshot" ? "Sample" : rt?.basis === "quote" ? "Live quotes" : "Estimate";
  return (
    <section className={"pb-result light-" + r.light} aria-labelledby="pb-h" id="results">
      <p className="pb-kicker">Before you buy {usd(r.usd)} of <b>{r.symbol}</b>{r.name && r.name.toLowerCase() !== String(r.symbol).toLowerCase() ? " (" + r.name + ")" : ""}</p>
      <p className={"pb-light tag-" + L.door}><span className="dot" aria-hidden="true" />{L.label}<span className="pb-scope">Round trip: buy, then sell</span></p>
      <h2 id="pb-h" className="pb-line">{r.line || "Egress can't tell what you'd get back for this one."}</h2>
      {r.note && <p className="rv-fine">{r.note}</p>}
      {r.priceNote && <p className="rv-fine">{r.priceNote}</p>}
      {rt && rt.hold > 0 && disputed && (
        <section className="pb-vs pb-vs-disputed" aria-labelledby="pb-vs-h">
          <h3 id="pb-vs-h" className="pb-vs-h">Price on screen vs real exit</h3>
          <p className="pb-vs-gap"><b>CoinGecko's price looks wrong for this token, so we don't compare against it.</b> Its price is disputed (see the reasons below and the proof), so Egress doesn't show it as the price on screen or a % loss against it.</p>
          <div className="pb-vs-grid">
            <div className="pb-vs-cell"><span className="pb-vs-k">Real exit</span><b className="pb-vs-n">{usd(Math.round(rt.getBack * 100) / 100)}</b><span className="pb-vs-s">{rt.basis === "quote" ? "what a live Jupiter sale of the tokens your " + usd(rt.put) + " buys returns" : "what selling the tokens your " + usd(rt.put) + " buys returns, estimated from pool size (no live quote came back)"}</span></div>
          </div>
        </section>
      )}
      {rt && rt.hold > 0 && !disputed && (
        <section className={"pb-vs" + (rt.basis === "quote" ? " is-live" : "")} aria-labelledby="pb-vs-h">
          <h3 id="pb-vs-h" className="pb-vs-h">Price on screen vs real exit</h3>
          <div className="pb-vs-grid">
            <div className="pb-vs-cell"><span className="pb-vs-k">On screen</span><b className="pb-vs-n">{usd(Math.round(rt.hold * 100) / 100)}</b><span className="pb-vs-s">what CoinGecko's price says the tokens your {usd(rt.put)} buys are worth</span></div>
            <span className="pb-vs-arrow" aria-hidden="true">→</span>
            <div className="pb-vs-cell"><span className="pb-vs-k">Real exit</span><b className="pb-vs-n">{usd(Math.round(rt.getBack * 100) / 100)}</b><span className="pb-vs-s">{rt.basis === "quote" ? "what a live Jupiter sale of those tokens returns" : "what selling them returns, estimated from pool size (no live quote came back)"}</span></div>
          </div>
          <p className="pb-vs-gap">{rt.hold - rt.getBack >= 0.005 ? <>The real exit is <b>{usd(Math.round((rt.hold - rt.getBack) * 100) / 100)}</b> ({pct(Math.max(0, 1 - rt.getBack / rt.hold))}) less than the price on screen says.</> : <>The real exit matches the price on screen.</>}</p>
        </section>
      )}
      {rt && (
        <dl className="stats pb-stats">
          <div><dt>You put in</dt><dd><b>{usd(rt.put)}</b></dd></div>
          <div><dt>You'd get back today</dt><dd><b>about {usd(Math.round(rt.getBack * 100) / 100)}</b>{!disputed && <span className="dd-sub">{pct(Math.max(0, rt.lostPct))} gone · {rt.basis === "quote" ? "less than screen price vs CoinGecko's price: buying " + pct(rt.buyCost) + ", selling " + pct(rt.sellCost) : "estimated pool impact: buying " + pct(rt.buyCost) + ", selling " + pct(rt.sellCost)}</span>}{disputed && <span className="dd-sub">Live Jupiter quote. Price data conflicts, so other sizes can't be estimated.</span>}</dd></div>
          {!disputed && <div><dt>Biggest buy that's still easy to sell</dt><dd>{(() => { const t = tokenSafeSellSummary(r); return <>{t.basis == null ? t.value : <><b>{t.value}</b> <span className="chip chip-sm">{t.label}</span></>}{t.sub && <span className="dd-sub">{t.sub}</span>}{t.estimate && <span className="dd-sub">{t.estimate} <span className="chip chip-sm">{LABELS.estimateFromPool}</span> The live quotes are used because they measure the real exit.</span>}</>; })()}</dd></div>}
          {disputed && <div><dt>Other sizes</dt><dd>Price data conflicts, so other sizes can't be estimated.</dd></div>}
        </dl>
      )}
      {r.mint && <TokenWatchButton mint={r.mint} symbol={r.symbol} />}
      {r.priced && r.source !== "snapshot" && !disputed && <Ladder token={r.mint} custom={r.ladder?.custom || r.roundTrip?.hold || r.usd} initial={r.ladder} what="what your buy would be worth" />}
      <h3 className="pb-why-h">Why {L.label.split(" · ")[0].toLowerCase()}?</h3>
      <ul className="pb-reasons">{(disputed ? r.reasons.filter((t) => !/\$[\d,]+/.test(t) && !/pool impact|shortfall|sellable|safe sell/i.test(t)) : r.reasons).map((t, i) => <li key={i}>{t}</li>)}{disputed && <li>Price data conflicts, so other sizes can't be estimated.</li>}</ul>
      {r.trend && <Trend tr={{ ...r.trend }} />}
      <p className="basis-line"><span className={"basis" + (basis === "Live quotes" ? " live" : "")}>{basis}</span> {r.confidence && <span className={"chip chip-sm conf-" + r.confidence}>{priceQuoteLabel({ price: r.confidence })}</span>} {r.safetyChecks?.status && <span className={"chip chip-sm safety-" + r.safetyChecks.status}>{safetyLabel({ safety: r.safetyChecks.status })}</span>} <span className="mini-note">{basis === "Live quotes" ? "Jupiter was asked" + (when ? " at " + when : "") + " what " + usd(r.usd) + " would buy, and what selling those tokens straight back would return." : basis === "Sample" ? "Saved real data, not today's price." : "Worked out" + (when ? " at " + when : "") + " from how much money sits in its trading pools. No live quote came back."}</span></p>
      {r.freshness?.length > 0 && <p className="mini-note pb-fresh"><span className="pb-fresh-k">Data freshness:</span> {r.freshness.map((f, i) => <span key={f.source}>{i > 0 ? " · " : ""}{f.source} ({f.what}), {mounted ? agoLabel(f.at, now) || "time unknown" : "…"}</span>)}</p>}
      {r.safetyChecks?.status === "incomplete" && <p className="mini-note pb-safety-note">No data came back for its {r.safetyChecks.missing.join(" and ")} (from CoinGecko{r.safetyChecks.missing.some((m) => /authority/.test(m)) ? " or a direct Solana read" : ""}), so Egress can't say whether that is safe. Missing is never counted as safe.</p>}
      {r.holding?.holders?.source === "solana" && <p className="mini-note pb-chain-note">CoinGecko had no holder split for it, so Egress read the 20 largest token accounts and the total supply on Solana directly (source: Solana on-chain). Top 10 accounts hold {r.holding.holders.top10.toFixed(1)}%. Pools and exchanges count as accounts.</p>}
      {r.holding?.lockSources && (r.holding.lockSources.freeze === "solana" || r.holding.lockSources.mint === "solana") && <p className="mini-note pb-chain-note">CoinGecko had no value for its {[r.holding.lockSources.freeze === "solana" && "freeze authority", r.holding.lockSources.mint === "solana" && "mint authority"].filter(Boolean).join(" or ")}, so Egress read the token's mint account on Solana directly (source: Solana on-chain{r.holding.tokenProgram === "token-2022" ? ", Token-2022" : ""}): {r.holding.lockSources.freeze === "solana" ? "freeze authority " + (r.holding.locks?.freeze ? "still set" : "revoked") : ""}{r.holding.lockSources.freeze === "solana" && r.holding.lockSources.mint === "solana" ? ", " : ""}{r.holding.lockSources.mint === "solana" ? "mint authority " + (r.holding.locks?.mint ? "still set" : "revoked") : ""}.</p>}
      {r.matches?.length > 1 && (
        <p className="mini-note pb-matches">Not the one you meant? {r.matches.slice(1).map((m, i) => <span key={m.mint}>{i > 0 ? ", " : ""}<a href={"/check/" + m.mint + "?amount=" + r.usd}>{m.symbol}{m.name && m.name !== m.symbol ? " (" + m.name + ")" : ""}</a></span>)}. Always compare the address with the project's own site.</p>
      )}
      <p className="cb-actions">
        <CopyLink href={share} />
        <a className="btn ghost sm" href={"/api/card?buy=" + r.mint + "&usd=" + r.usd} target="_blank" rel="noreferrer">Share card</a>
      </p>
      {r.holding && (
        <details className="tc-toggle pb-proof">
          <summary>See the proof: pools, holders, buyers</summary>
          <p className="mini-note">The same exit check Egress runs on wallets, for the tokens your {usd(r.usd)} would buy.</p>
          <p className="mini-note pb-scope-note"><b>Light vs door.</b> The light above covers the whole round trip: the cost of buying plus the cost of selling. The door on this card covers selling only (what you'd hold, sold today). So a cheap sale can still sit under an amber light when buying costs more.</p>
          <HoldingCard h={r.holding} i={0} defaultOpen noLadder safeSell={disputed ? null : tokenSafeSell(r)} disputed={disputed} />
        </details>
      )}
      <p className="mint">Token address <code>{r.mint}</code></p>
      <DataBadge />
      <Useful where="prebuy" />
    </section>
  );
}
