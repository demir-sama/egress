/**
 * The one recoverable rule and the Exit Gap. Pure functions: no network, no clock reads (pass "now").
 *
 * Recoverable value of a holding = what Egress counts as getting back if the whole balance were sold today.
 * One rule, used by the wallet total, the Exit Gap, the reveal, the share card and the Blink:
 *  1. Unknown door (no liquidity figure and no live quote): not verifiable, counted as $0 and shown as "can't verify".
 *  2. A blocking red flag (no sell route, impostor ticker, honeypot, issuer freeze on an unlisted token): $0, "no way out".
 *  3. A live Jupiter quote: counted at what the quote pays in USDC (never more than the displayed value), even when the
 *     door is Jammed because a full sale loses over 10%. The sale still pays that much, and the card says so.
 *  4. No quote, pool-size estimate: counted at the estimate for Open and Narrow doors. A Jammed door with no quote counts $0,
 *     because Egress won't count money it can't confirm.
 * Exit Gap = displayed value (CoinGecko price x balance) - recoverable value. It splits exactly into
 * "execution shortfall" (quoted holdings) + "estimated pool impact" (estimated holdings) + "no way out" + "can't verify".
 */

/** Red flags that close the door whatever a quote says. "thin" (under $1,000 of liquidity) is not one: a live quote can still pay. */
export const BLOCKING = Object.freeze(["noroute", "impostor", "honeypot", "freeze"]);

/** A quote younger than this is "live"; older ones (CDN or in-memory cache) are labelled "cached" with their age. */
export const LIVE_MAX_AGE_MS = 120_000;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pct = (x) => (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";
const money = (n) => "$" + (n >= 1e4 ? Math.round(n).toLocaleString("en-US") : n.toLocaleString("en-US", { maximumFractionDigits: 2 }));

const BLOCK_TEXT = {
  noroute: "Jupiter found no way to sell it for USDC right now",
  impostor: "it copies a famous ticker but is not the real token",
  honeypot: "it is flagged as a honeypot (buys work, sells may not)",
  freeze: "its issuer can freeze holders' tokens",
};

/**
 * @typedef {"shortfall"|"poolImpact"|"noexit"|"unverified"|"priceUncertain"} GapKind  where the holding's gap goes in the Exit Gap split
 * @typedef {"quote"|"estimate"|"none"} Basis
 * @typedef {"high"|"medium"|"low"|"none"} Confidence
 * @typedef {{ usd:number, kind:GapKind, basis:Basis, rule:string, text:string, confidence:Confidence }} Recoverable
 */

/**
 * The recoverable rule for one analysed holding (output of analyzeHolding, or the same shape).
 * @param {{value:number, verdict:string, flags:{level:string,code:string}[], est:{basis?:string, receive:number, slip:number}, locksChecked?:boolean, reserveKnown?:boolean, tokenType?:string, priceSource?:string}} h
 * @returns {Recoverable}
 */
export function recoverableOf(h) {
  const value = Math.max(0, num(h?.value));
  const est = h?.est || { receive: 0, slip: 1 };
  const quoted = est.basis === "quote";
  const capConf = (c) => (h?.priceSource === "pool" && c === "high" ? "medium" : c);
  if (h?.verdict === "unknown") {
    return { usd: 0, kind: "unverified", basis: "none", rule: "unknown", confidence: "none", text: "Not counted. CoinGecko has no liquidity figure for it and no live quote came back, so Egress can't verify a way out." };
  }
  const block = (h?.flags || []).find((f) => f.level === "red" && BLOCKING.includes(f.code));
  if (block) {
    const sure = block.code === "noroute" || block.code === "impostor";
    return { usd: 0, kind: "noexit", basis: quoted ? "quote" : block.code === "noroute" ? "quote" : "estimate", rule: "blocked:" + block.code, confidence: capConf(sure ? "high" : "medium"), text: "Counted as $0: " + BLOCK_TEXT[block.code] + "." };
  }
  if (h?.refPrice?.uncertain) {
    // The shown value rests on a disputed price, so the gap against it isn't a confident number. A live quote's USDC is
    // real money and still counts; the rest goes to a separate "price uncertain" bucket outside the Exit Gap headline.
    const usd = quoted ? Math.min(value, Math.max(0, num(est.receive))) : 0;
    return { usd, kind: "priceUncertain", basis: quoted ? "quote" : "estimate", rule: quoted ? "uncertain-quote" : "uncertain-estimate", confidence: "low",
      text: quoted ? "Counted at Jupiter's live quote, " + money(usd) + ". The rest of its shown value is set aside as price uncertain, because CoinGecko's prices for it disagree." : "Not counted. CoinGecko's prices for it disagree and no live quote came back, so its shown value is set aside as price uncertain." };
  }
  if (quoted) {
    const usd = Math.min(value, Math.max(0, num(est.receive)));
    const jammed = h.verdict === "stuck";
    return {
      usd, kind: "shortfall", basis: "quote", rule: jammed ? "quote-jammed" : "quote", confidence: capConf(h.locksChecked ? "high" : "medium"),
      text: jammed
        ? "Counted at Jupiter's live quote, " + money(usd) + ". The door is jammed because the execution shortfall for a full sale is " + pct(num(est.slip)) + ", but that sale would still pay this much."
        : "Counted at Jupiter's live quote for the whole balance, " + money(usd) + ".",
    };
  }
  if (h.verdict === "stuck") {
    const thin = (h.flags || []).some((f) => f.code === "thin");
    return { usd: 0, kind: "noexit", basis: "estimate", rule: "estimate-jammed", confidence: capConf("low"), text: "Counted as $0. No live quote came back, and " + (thin ? "its pools hold under $1,000" : "the estimated pool impact of a full sale is " + pct(num(est.slip))) + ". Egress doesn't count money it can't confirm." };
  }
  const usd = Math.min(value, Math.max(0, num(est.receive)));
  return { usd, kind: "poolImpact", basis: "estimate", rule: "estimate", confidence: capConf(h.locksChecked && (h.reserveKnown || h.tokenType === "native") ? "medium" : "low"), text: "Counted at an estimate from the size of its pools, " + money(usd) + ". No live quote for this one." };
}

/**
 * Exit Gap for a list of analysed holdings (each with .recoverable, or computed here).
 * @param {any[]} holdings
 */
export function exitGap(holdings) {
  const list = (holdings || []).map((h) => ({ h, r: h.recoverable || recoverableOf(h) }));
  let displayed = 0, recoverable = 0, shortfall = 0, poolImpact = 0, noExit = 0, unverified = 0, priceUncertain = 0, narrow = 0, jammed = 0, quotedValue = 0;
  const counts = { walk: 0, squeeze: 0, stuck: 0, unknown: 0 };
  for (const { h, r } of list) {
    const v = Math.max(0, num(h.value));
    displayed += v; recoverable += r.usd;
    if (r.kind === "unverified") unverified += v;
    else if (r.kind === "noexit") noExit += v - r.usd;
    else if (r.kind === "shortfall") shortfall += v - r.usd;
    else if (r.kind === "priceUncertain") priceUncertain += v - r.usd;
    else poolImpact += v - r.usd;
    if (h.verdict === "squeeze") narrow += v;
    if (h.verdict === "stuck") jammed += v;
    if (h.est?.basis === "quote") quotedValue += v;
    if (counts[h.verdict] != null) counts[h.verdict]++;
  }
  // Shown = recoverable + Exit Gap + price uncertain, exactly. The headline gap leaves out value whose price is disputed.
  const gap = displayed - recoverable - priceUncertain;
  const topRisks = list
    .map(({ h, r }) => ({ address: h.address, symbol: h.symbol, verdict: h.verdict, value: num(h.value), recoverable: r.usd, gap: num(h.value) - r.usd, share: num(h.value) > 0 ? (num(h.value) - r.usd) / num(h.value) : 0, kind: r.kind, basis: r.basis }))
    .filter((x) => x.gap >= 1 && x.kind !== "priceUncertain")
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 5);
  const quotedShare = displayed > 0 ? quotedValue / displayed : 0;
  const unverifiedShare = displayed > 0 ? unverified / displayed : 0;
  return {
    displayed, recoverable, gap,
    gapShare: displayed > 0 ? gap / displayed : 0,
    efficiency: displayed > 0 ? recoverable / displayed : null,
    split: { shortfall, poolImpact, noExit, unverified },
    priceUncertain,
    exposure: { narrow, jammed, atRisk: narrow + jammed, atRiskShare: displayed > 0 ? (narrow + jammed) / displayed : 0 },
    counts, topRisks,
    quotedShare,
    confidence: walletConfidence(quotedShare, unverifiedShare, displayed),
  };
}

/** Wallet confidence from how much of the displayed value live quotes back, and how much can't be verified. */
export function walletConfidence(quotedShare, unverifiedShare, displayed = 1) {
  if (!(displayed > 0)) return "none";
  if (quotedShare >= 0.8 && unverifiedShare < 0.05) return "high";
  if (quotedShare >= 0.5 && unverifiedShare < 0.2) return "medium";
  return "low";
}

/**
 * What the check covered, in plain sentences. Nothing hidden: every limit that shaped the numbers is listed.
 * @param {{holdings:any[], tier?:string, quoteLimit?:number, lockLimit?:number, capped?:boolean, cap?:number, source?:string, limits?:string[]}} w
 */
export function coverageOf(w) {
  const holdings = w?.holdings || [];
  const n = holdings.length;
  const quoted = holdings.filter((h) => h.est?.basis === "quote").length;
  const asked = holdings.filter((h) => h.quote).length;
  const locks = holdings.filter((h) => h.locksChecked).length;
  const cap = w?.cap || 100;
  const notes = [];
  if (n === 0) return { holdings: 0, quoted: 0, asked: 0, locksChecked: 0, capped: false, notes: ["No token worth $1 or more was found in this wallet."] };
  notes.push("Tokens worth under $1 are left out.");
  if (w?.capped) notes.push("Only the " + cap + " largest holdings were included. CoinGecko returns at most " + cap + " per wallet, so smaller ones are missing from both the displayed and recoverable totals.");
  notes.push("Live Jupiter quotes were requested for the " + Math.min(n, w?.quoteLimit || 10) + " largest tokens" + (asked > quoted ? " (" + quoted + " came back with a price, " + (asked - quoted) + " without)" : "") + "." + (n > Math.min(n, w?.quoteLimit || 10) ? " The other " + (n - Math.min(n, w?.quoteLimit || 10)) + " use an estimate from pool size." : ""));
  notes.push("Safety checks (freeze, new supply, holders, crowd) ran for " + locks + " of " + n + " tokens" + (locks < n ? "; the rest were judged on liquidity and quotes only." : "."));
  for (const l of w?.limits || []) notes.push(l);
  return { holdings: n, quoted, asked, locksChecked: locks, capped: Boolean(w?.capped), cap, notes };
}

/**
 * The label a number deserves right now: live quote, cached quote (with age), estimate, unavailable, or recorded sample.
 * @param {{basis:Basis}} rec @param {{source?:string, fetchedAt?:string, capturedAt?:string}} d @param {string|null|undefined} quotedAt
 * @param {number} now epoch ms
 * @returns {{key:"live"|"cached"|"estimate"|"unavailable"|"sample", text:string}}
 */
export function dataLabel(rec, d, quotedAt, now) {
  if (d?.source === "snapshot") return { key: "sample", text: "Recorded sample" };
  if (!rec || rec.basis === "none") return { key: "unavailable", text: "Unavailable" };
  if (rec.basis === "estimate") return { key: "estimate", text: "Estimate" };
  const at = Date.parse(quotedAt || d?.fetchedAt || "");
  if (!Number.isFinite(at)) return { key: "cached", text: "Cached quote" };
  const age = Math.max(0, now - at);
  if (age <= LIVE_MAX_AGE_MS) return { key: "live", text: "Live quote" };
  return { key: "cached", text: "Cached quote · " + ageText(age) + " old" };
}

/** "45 s", "12 min", "3 h", "2 days". @param {number} ms */
export function ageText(ms) {
  const s = Math.round(ms / 1000);
  if (s < 60) return s + " s";
  if (s < 3600) return Math.round(s / 60) + " min";
  if (s < 172800) return Math.round(s / 3600) + " h";
  return Math.round(s / 86400) + " days";
}

/**
 * Price for a token CoinGecko gives no token-level price for: the deepest pool that has a price for it, as base or quote.
 * @param {any} poolsBody /onchain/networks/solana/tokens/{mint}/pools response @param {string} mint
 * @returns {{price:number, pool:string|null, poolAddress:string|null}|null}
 */
export function poolPrice(poolsBody, mint) {
  let best = null;
  for (const p of poolsBody?.data || []) {
    const a = p.attributes || {};
    const base = p.relationships?.base_token?.data?.id, quote = p.relationships?.quote_token?.data?.id;
    const price = base === "solana_" + mint ? Number(a.base_token_price_usd) : quote === "solana_" + mint ? Number(a.quote_token_price_usd) : NaN;
    const reserve = Number(a.reserve_in_usd);
    if (!(price > 0) || !Number.isFinite(reserve)) continue;
    if (!best || reserve > best.reserve) best = { price, reserve, pool: a.name || null, poolAddress: a.address || null };
  }
  return best ? { price: best.price, pool: best.pool, poolAddress: best.poolAddress } : null;
}
