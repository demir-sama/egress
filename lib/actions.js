/**
 * Solana Action + Blink: "Egress exit check". Read-only by design.
 * Every button is a "post" action: the server answers with text (type "post"), never a transaction,
 * so a Blink client never asks anyone to sign or send anything. Spec: solana-developers/solana-actions.
 */
import { checkToken, walletWithFallback, isSolanaAddress, DEMO_WALLET } from "./coingecko.js";
import { buildReveal } from "./reveal.js";
import { plainReason, nextStep } from "./plain.js";
import { usd, LABEL } from "../components/format.js";
import { isSolName, resolveSolName } from "./sns.js";
import { prebuyCheck } from "./prebuy-data.js";
import { parseAmount, cleanQuery, LIGHT, safeBuyText } from "./prebuy.js";
import { sellBasisLabel } from "./labels.js";

import { SITE, ACTION_PATH, icon, splitAmount, DEFAULT_ACTION_USD } from "./action-meta.js";
export { SITE, ACTION_PATH, ACTION_HEADERS, actionGet, icon } from "./action-meta.js";

/** A result shown inline in the Blink, with one link back to the full check. */
function result(title, description, v, openHref) {
  return {
    type: "post",
    message: description,
    links: { next: { type: "inline", action: {
      type: "action", icon: icon(v), title, description, label: "Open in Egress",
      links: { actions: [{ type: "external-link", label: "Open the full check in Egress", href: openHref }] },
    } } },
  };
}

export class ActionInputError extends Error {}


/** POST: run the same engine as the site and answer with text. @param {URLSearchParams} q @param {any} body */
export async function actionPost(q, body) {
  const account = typeof body?.account === "string" ? body.account : "";
  if (q.get("open")) {
    // external-link step: only links built here, to our own site.
    const w = q.get("wallet"), m = q.get("mint"), u = Number(q.get("usd")), b = q.get("buy");
    if (b && isSolanaAddress(b)) return { type: "external-link", externalLink: SITE + "/check/" + b + "?amount=" + (parseAmount(u) ?? 500) };
    const link = w === "demo" ? SITE + "/?demo=1" : w && isSolanaAddress(w) ? SITE + "/?address=" + w : m && isSolanaAddress(m) ? SITE + "/check/" + m + "?amount=" + (u >= 1 ? u : 500) : SITE;
    return { type: "external-link", externalLink: link };
  }
  if (q.get("buy") != null) {
    const rawBuy = q.get("buy") || body?.data?.token || body?.data?.buy;
    const usdGiven = q.has("usd") || body?.data?.usd != null;
    // Old two-box links (?buy=BONK&usd=1000) still work. The one-box form puts the amount after the name.
    const sp = usdGiven ? { text: String(rawBuy ?? ""), amount: null } : splitAmount(rawBuy);
    let tq = cleanQuery(sp.text);
    let amt = usdGiven ? parseAmount(q.get("usd") || body?.data?.usd) : parseAmount(sp.amount ?? DEFAULT_ACTION_USD);
    if (!tq) throw new ActionInputError("Type a token name, symbol or address.");
    if (amt == null) throw new ActionInputError("Enter an amount between $1 and $10,000,000.");
    let r;
    try { r = await prebuyCheck(tq, amt); } catch (e) {
      const notFound = e?.name === "NotFoundError" || /Couldn't find/.test(String(e?.message));
      if (notFound && !usdGiven && sp.amount != null) {
        // The trailing number may be part of the name ("Token 2022"): try the whole text at the default amount.
        const whole = cleanQuery(rawBuy);
        if (!whole) throw new ActionInputError(e.message);
        try { tq = whole; amt = DEFAULT_ACTION_USD; r = await prebuyCheck(tq, amt); } catch (e2) { throw new ActionInputError(e.message); }
      } else if (notFound) throw new ActionInputError(e.message); else throw e;
    }
    if (!r.priced || !r.roundTrip) throw new ActionInputError("CoinGecko has no price or pool data for " + r.symbol + ", so Egress can't tell what you'd get back. Don't buy what nobody can price.");
    const sbt = safeBuyText(r);
    const safe = sbt.basis == null ? "" : " Biggest buy that's still easy to sell: " + sbt.value.replace(/^U/, "u").replace(/^A/, "a") + " (" + sellBasisLabel(sbt.basis).toLowerCase() + ").";
    const src = r.source === "snapshot" ? " (recorded sample)" : "";
    const text = "Before you buy " + r.symbol + src + ": " + LIGHT[r.light].label + ". " + r.line + safe + " " + r.reasons.slice(0, 2).join(" ") + " Data by CoinGecko API" + (r.roundTrip.basis === "quote" ? ", quotes by Jupiter." : ".");
    return result(r.symbol + ": " + LIGHT[r.light].label, text, LIGHT[r.light].door, ACTION_PATH + "?open=1&buy=" + r.mint + "&usd=" + amt);
  }
  const mintRaw = q.get("mint");
  if (mintRaw) {
    const usdGiven = q.has("usd") || body?.data?.usd != null;
    const sp = usdGiven ? { text: mintRaw.trim(), amount: null } : splitAmount(mintRaw);
    const mint = sp.text;
    const amt = usdGiven ? Number(q.get("usd") || body?.data?.usd) : sp.amount != null ? Number(String(sp.amount).replace(/,/g, "")) : DEFAULT_ACTION_USD;
    if (!isSolanaAddress(mint)) throw new ActionInputError("That doesn't look like a Solana token address.");
    if (!(amt >= 1 && amt <= 10_000_000)) throw new ActionInputError("Enter an amount between $1 and $10,000,000.");
    const r = await checkToken(mint, amt);
    if (!r.priced) throw new ActionInputError("CoinGecko has no price for this token, so Egress can't tell if you could sell it.");
    const h = r.holding;
    const text = "If you bought " + usd(amt) + " of " + h.symbol + ": " + LABEL[h.verdict] + ". " + plainReason(h) + " Next step: " + nextStep(h) + " Data by CoinGecko API, sell quote by Jupiter.";
    return result(h.symbol + ": " + LABEL[h.verdict], text, h.verdict, ACTION_PATH + "?open=1&mint=" + mint + "&usd=" + amt);
  }
  let w = (q.get("wallet") || "").trim();
  let label = "";
  if (w === "me") { w = account; label = "your connected wallet"; }
  else if (w === "demo") { w = DEMO_WALLET; label = "the demo wallet"; }
  else if (isSolName(w)) { const name = w; w = (await resolveSolName(w)) || ""; if (!w) throw new ActionInputError("Couldn't find a wallet for " + name + "."); label = name + " (" + w.slice(0, 4) + "…" + w.slice(-4) + ")"; }
  if (!isSolanaAddress(w)) throw new ActionInputError("That doesn't look like a Solana wallet address or .sol name.");
  const d = await walletWithFallback(w);
  const who = label || w.slice(0, 4) + "…" + w.slice(-4);
  const back = ACTION_PATH + "?open=1&wallet=" + (w === DEMO_WALLET ? "demo" : w);
  if (!d.holdings.length) return result("Nothing to check", "No token worth more than $1 in " + who + ".", "none", back);
  const rv = buildReveal(d);
  const counts = d.counts.walk + " open, " + d.counts.squeeze + " narrow, " + d.counts.stuck + " jammed";
  const src = d.source === "live" ? "" : " (recorded sample)";
  if (rv.status === "none") return result("No real gap found", "Checked " + who + src + ": every token we could check sells within 2% of what it looks worth. Doors: " + counts + ". Data by CoinGecko API.", "walk", back);
  const h = rv.holding;
  const text = "Biggest gap in " + who + src + ": " + h.symbol + ". Looks like " + usd(rv.value) + ". You'd get about " + usd(rv.get) + ". " + plainReason(h) + " Next step: " + nextStep(h) + " Doors: " + counts + ". Data by CoinGecko API, sell quote by Jupiter.";
  return result(h.symbol + ": looks like " + usd(rv.value) + ", you'd get about " + usd(rv.get), text, h.verdict, back);
}
