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

/** @param {{ d: any, refreshing?: boolean }} props */
export function Reveal({ d, refreshing }) {
  const r = buildReveal(d);
  const when = whenLabel(r.basis.at);
  const chip = (
    <p className="rv-label">
      <span className={"rv-kind rv-" + r.basis.kind}>{KIND[r.basis.kind]}{when ? " · " + when : ""}</span>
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
        <p className="rv-fine">{explain(r, when)} Data by CoinGecko API.</p>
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
      <p className="rv-fine">{explain(r, when)} Data by CoinGecko API.</p>
    </section>
  );
}
