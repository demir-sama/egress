"use client";
/** The one big reveal: the holding with the biggest real gap between looks-like and you'd-get. */
import { buildReveal } from "../lib/reveal.js";
import { plainReason, nextStep } from "../lib/plain.js";
import { usd, whenLabel } from "./format";

const KIND = { quote: "Live quote", estimate: "Estimate", sample: "Sample" };

/** One sentence that says exactly what the label means, with the time. */
function explain(r, when) {
  const at = when ? " at " + when : "";
  if (r.basis.kind === "sample") return "Sample: saved real data" + (when ? " recorded " + when : "") + ". It is not today's price.";
  if (r.status === "gap" && r.basis.kind === "quote") return r.holding.quote?.ok === false ? "Live quote: Jupiter was asked" + at + " and found no way to sell it." : "Live quote: what Jupiter said selling the whole balance would return" + at + ".";
  if (r.status === "none" && r.basis.kind === "quote") return "Live quote: Jupiter was asked" + at + " about the largest tokens; the rest are estimates.";
  return "Estimate: worked out" + at + " from the size of its trading pools. No live quote was available.";
}

/** Sample keeps a visible note (it is not today's price); otherwise the explanation sits behind "What does this mean?". */
function Help({ r, when }) {
  return (
    <>
      {r.basis.kind === "sample" && <p className="rv-fine">Saved real data, not today's price.</p>}
      <details className="rv-help">
        <summary>What does this mean?</summary>
        <ul>
          <li><b>Looks like</b> is the token's price on CoinGecko times how much this wallet holds. It's the number a wallet app shows.</li>
          <li><b>You'd get</b> is what selling all of it would really return in USDC, a coin worth $1. Few buyers means your own sale pushes the price down as you sell.</li>
          <li>{explain(r, when)}</li>
        </ul>
      </details>
    </>
  );
}

/** @param {{ d: any, refreshing?: boolean }} props */
export function Reveal({ d, refreshing }) {
  const r = buildReveal(d);
  const when = whenLabel(r.basis.at);
  const chip = (
    <p className="rv-label">
      <span className={"rv-kind rv-" + r.basis.kind}>{KIND[r.basis.kind]}{when ? " · " + when : ""}</span>
      <span className="rv-src">Data by CoinGecko API</span>
      {refreshing && <span className="rv-refresh" role="status"><span className="spinner" aria-hidden="true" /> Loading live data…</span>}
    </p>
  );
  if (r.status === "none") {
    return (
      <section className="reveal none" aria-labelledby="rv-h">
        <p className="rv-eyebrow" id="rv-h">Biggest gap in this wallet</p>
        <p className="rv-big"><span>No real gap found.</span></p>
        <p className="rv-why">{r.checked > 0 ? "Every token we could check can be sold for within 2% of what it looks worth." : "There is nothing here we could check."}{r.unknown > 0 ? " " + r.unknown + " token" + (r.unknown > 1 ? "s" : "") + " could not be checked and " + (r.unknown > 1 ? "are" : "is") + " not counted." : ""}</p>
        {chip}
        <Help r={r} when={when} />
      </section>
    );
  }
  const h = r.holding;
  return (
    <section className={"reveal v-" + h.verdict} aria-labelledby="rv-h">
      <p className="rv-eyebrow" id="rv-h">Biggest gap in this wallet: <b>{h.symbol}</b>{h.name && h.name.toLowerCase() !== h.symbol.toLowerCase() ? " (" + h.name + ")" : ""}</p>
      <p className="rv-big">
        <span className="rv-a">Looks like <b className="num">{usd(r.value)}</b>.</span>{" "}
        <span className="rv-b">You'd get about <b className="num">{usd(r.get)}</b>.</span>
      </p>
      <p className="rv-why">{plainReason(h)}</p>
      <p className="next"><b>Next step:</b> {nextStep(h)}</p>
      {chip}
      <Help r={r} when={when} />
    </section>
  );
}
