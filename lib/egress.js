/**
 * Egress exit engine.
 *
 * Pure functions only: no network, no globals, no clock reads (pass "now").
 * Input is raw CoinGecko API / GeckoTerminal JSON; output is plain objects for the UI.
 * Three measurements, never mixed (see measuresOf and the Method page):
 *  - Execution shortfall: reference value (CoinGecko price x balance) minus a live Jupiter quote's USDC proceeds, in $ and %.
 *    Drives the verdict whenever a quote exists, because it is what the sale pays against what the wallet shows.
 *  - Jupiter price impact: priceImpactPct exactly as Jupiter reports it for that swap (a fraction, 1 = 100%). Shown, never
 *    used for the verdict: Jupiter measures it against its own reference price, which can differ from CoinGecko's.
 *  - Estimated pool impact: the model below, used for the verdict only when no live quote exists.
 * Estimated pool impact is a constant-product approximation over the token's side of its pools: CoinGecko's token-level
 * total_reserve_in_usd, which counts only the token's own side (aggregators route across pools, so the total is the
 * relevant depth). Concentrated-liquidity pools can differ; the UI says so.
 */

/** @typedef {"walk" | "squeeze" | "stuck" | "unknown"} Verdict */
/** @typedef {"red" | "amber" | "info" | "ok"} FlagLevel */
/** @typedef {{ level: FlagLevel, code: string, text: string }} Flag */
/** @typedef {{ slip: number, receive: number, sellableAt2: number, openFraction: number }} ExitEstimate */
/**
 * @typedef {Object} Holding
 * @property {string} address @property {string} symbol @property {string} name
 * @property {string} tokenType "native" | "spl"
 * @property {number} value USD value of the position
 * @property {number} reserve Total liquidity across the token's pools (USD)
 * @property {ExitEstimate} est
 * @property {Verdict} verdict
 * @property {string} reason Plain-language reason for the verdict
 * @property {Flag[]} flags
 * @property {boolean} locksChecked Whether token info (authorities, holders) was fetched
 * @property {Array<{address:string,name:string,dex:string|null,reserveUsd:number,createdAt:string|null}>} pools
 * @property {number|null} ageDays Age of the oldest known pool
 * @property {{top10:number,next10:number,next20:number,rest:number,updated:string|null}|null} holders
 * @property {number|null} devHolding
 */

import { recoverableOf, exitGap, poolPrice } from "./recoverable.js";
import { evidenceOf } from "./evidence.js";

/** Verdict thresholds, exported so the README and tests share one source of truth. */
export const THRESHOLDS = Object.freeze({
  walkMaxSlip: 0.02,      // full exit at <= 2% estimated impact
  squeezeMaxSlip: 0.10,   // above 10% is stuck
  minLiquidityUsd: 1000,  // under this, stuck
  establishedReserveUsd: 5e6, // deep + verified assets get authority flags as info
  concentrationPct: 50,   // top-10 holders share that triggers a warning
  youngPoolDays: 7,
  minHoldingUsd: 1,
  // "Deep and widely traded": listed or verified, not an impostor, at least $1M in pools, at least $1M traded in 24 h
  // across its pools, and trading for 30+ days. For these, holder concentration under 90% and a busy-wallet crowd are
  // shown as context (info), because exchanges, treasuries, pools and market makers normally dominate both.
  widelyReserveUsd: 1e6,
  widelyVolumeUsd: 1e6,
  widelyMinAgeDays: 30,
  widelyConcentrationPct: 90,
  // CoinGecko's token price vs its deepest pool's price: a bigger gap than this makes the reference price uncertain.
  refPriceGap: 0.25,
});

/**
 * Crowd check thresholds (trades on the token's main pool, last 24 h, newest 300 max).
 * Almost no trading (code "empty"): under 10 trades or under 5 wallets. Few traders ("party"): under 25 wallets, or the
 * top 5 wallets made 70%+ of the volume. Many traders ("packed"): everything else. A small crowd is not proof
 * of anything: it means fewer wallets around to sell to. Shown on screen and in the README.
 */
export const CROWD = Object.freeze({
  emptyMaxTrades: 10,
  emptyMaxWallets: 5,
  partyMaxWallets: 25,
  partyTop5Share: 0.7,
  sampleCap: 300,
  maxDots: 60,
});

/** One door vocabulary everywhere: verdict code -> door state and action. */
export const DOOR = Object.freeze({
  walk: { door: "Open", action: "walk out" },
  squeeze: { door: "Narrow", action: "squeeze through" },
  stuck: { door: "Jammed", action: "stuck" },
  unknown: { door: "Unknown", action: "not enough data" },
});

/** Canonical mints for tickers that scammers copy. */
export const CANONICAL = Object.freeze({
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  SOL: "So11111111111111111111111111111111111111112",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
});

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const yes = (v) => (typeof v === "string" ? v.toLowerCase() === "yes" : v === true);
/** True when CoinGecko returned a usable liquidity number (0 counts; null/missing does not). */
export const reserveKnown = (h) => h?.token_type === "native" || (h?.total_reserve_in_usd != null && h.total_reserve_in_usd !== "" && Number.isFinite(Number(h.total_reserve_in_usd)));
const pct = (x) => (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";

/**
 * Estimate the cost of selling a whole position into a token side of T dollars.
 * T is CoinGecko's token-level total_reserve_in_usd as it is: that figure already counts only the token's own side of its pools
 * (checked 13 Dec 2026 against pool composition for 14 tokens, see test/fixtures/reserve-evidence.json), so it is NOT halved.
 * A pool-level reserve_in_usd counts both sides; halve that one before using it as T.
 * @param {number} valueUsd @param {number} tokenSideUsd @returns {ExitEstimate}
 */
export function estimateExit(valueUsd, tokenSideUsd) {
  const V = Math.max(0, num(valueUsd));
  const T = Math.max(0, num(tokenSideUsd));
  if (T <= 0) return { slip: V > 0 ? 1 : 0, receive: 0, sellableAt2: 0, openFraction: V > 0 ? 0 : 1 };
  const slip = V / (T + V);
  const sellableAt2 = (THRESHOLDS.walkMaxSlip * T) / (1 - THRESHOLDS.walkMaxSlip);
  return { slip, receive: V * (1 - slip), sellableAt2, openFraction: V > 0 ? Math.min(1, sellableAt2 / V) : 1 };
}

/**
 * Detect a holding that borrows a well-known ticker but is not the real mint.
 * @param {{symbol?:string, address?:string, token_type?:string}} h
 */
export function isImpostor(h) {
  const sym = String(h.symbol || "").trim().toUpperCase();
  if (h.token_type === "native" || !CANONICAL[sym]) return false;
  if (sym === "SOL") return h.address !== CANONICAL.SOL;
  return h.address !== CANONICAL[sym];
}

/**
 * Build the list of locks/warnings for a holding.
 * @param {object} h raw balance row @param {object|null} info token info attributes
 * @param {number|null} ageDays @returns {Flag[]}
 */
export function buildFlags(h, info, ageDays, ctx = {}) {
  const reserve = num(h.total_reserve_in_usd);
  const flags = [];
  if (isImpostor(h)) {
    const sym = String(h.symbol).toUpperCase();
    flags.push({ level: "red", code: "impostor", text: "Impostor: uses the " + sym + " name but is not the real " + sym + " mint" });
  }
  const established = reserve >= THRESHOLDS.establishedReserveUsd && Boolean(info?.gt_verified || h.coingecko_coin_id) && !isImpostor(h);
  // Listed or verified but not deep: a freeze authority is a warning (amber), not a jam.
  const vouched = !established && Boolean(info?.gt_verified || h.coingecko_coin_id) && !isImpostor(h);
  const soft = (lvl) => (established ? "info" : lvl);
  if (info) {
    if (yes(info.is_honeypot)) flags.push({ level: "red", code: "honeypot", text: "Flagged as a honeypot (buys work, sells may not)" });
    if (yes(info.freeze_authority)) flags.push({ level: established ? "info" : vouched ? "amber" : "red", code: "freeze", text: established ? "Issuer keeps a freeze authority (normal for regulated stablecoins)" : vouched ? "Issuer can freeze holders' tokens (a listed token, but check who the issuer is)" : "Issuer can still freeze holders' tokens" });
    if (yes(info.mint_authority)) flags.push({ level: soft("amber"), code: "mint", text: "Issuer can still mint more supply" });
    const top10 = Number(info.holders?.distribution_percentage?.top_10);
    if (Number.isFinite(top10) && top10 >= THRESHOLDS.concentrationPct) {
      const ctxOnly = established || (ctx.widely && top10 < THRESHOLDS.widelyConcentrationPct);
      flags.push({ level: ctxOnly ? "info" : "amber", code: "concentration", text: "Top 10 wallets hold " + top10.toFixed(0) + "% of supply" + (ctxOnly ? " (normal for a deep, widely traded token: exchanges, treasuries and pools usually sit in the top 10)" : "") });
    }
    if (info.gt_verified) flags.push({ level: "ok", code: "verified", text: "Verified on GeckoTerminal, CoinGecko's onchain data site" });
  }
  if (h.token_type !== "native" && reserveKnown(h) && reserve < THRESHOLDS.minLiquidityUsd) flags.push({ level: "red", code: "thin", text: "Under $1,000 of liquidity across all pools, so there is almost nothing to sell into (thin, not a sign of fraud)" });
  if (ageDays !== null && ageDays < THRESHOLDS.youngPoolDays) flags.push({ level: "amber", code: "young", text: "Oldest pool is under 7 days old" });
  return flags;
}

/**
 * Turn an estimate and flags into a verdict with a plain-language reason.
 * @param {ExitEstimate} est @param {Flag[]} flags @returns {{verdict: Verdict, reason: string}}
 */
/**
 * Amber signals in order of how much they explain about selling: a disputed price first (every dollar figure rests on
 * it), then what an issuer can do (freeze, mint), then a brand-new pool, then crowd and holder structure.
 */
export const AMBER_ORDER = ["refprice", "freeze", "mint", "young", "crowd-empty", "concentration", "crowd-party"];
/** First amber flag by AMBER_ORDER. @param {Flag[]} flags */
export function topAmber(flags) {
  const a = flags.filter((f) => f.level === "amber");
  return a.sort((x, y) => (AMBER_ORDER.indexOf(x.code) + 99) % 99 - (AMBER_ORDER.indexOf(y.code) + 99) % 99)[0] || null;
}

export function classify(est, flags) {
  const red = flags.find((f) => f.level === "red");
  const amber = topAmber(flags);
  const src = est.basis === "quote" ? "Less than screen price: a live Jupiter quote pays about " : "Estimated pool impact: selling all at once would cost about ";
  const tail = est.basis === "quote" ? " less than CoinGecko's price × balance" : "";
  if (red) return { verdict: "stuck", reason: red.text + "." };
  if (est.slip > THRESHOLDS.squeezeMaxSlip) return { verdict: "stuck", reason: src + pct(est.slip) + tail + "." };
  if (est.slip > THRESHOLDS.walkMaxSlip) return { verdict: "squeeze", reason: src + pct(est.slip) + tail + ". Leave in smaller pieces." };
  if (amber && amber.code.startsWith("crowd")) return { verdict: "squeeze", reason: "The pools can take it, but the crowd is thin. " + amber.text + "." };
  if (amber) return { verdict: "squeeze", reason: "The pools can take it, but: " + amber.text.charAt(0).toLowerCase() + amber.text.slice(1) + "." };
  return { verdict: "walk", reason: src + pct(est.slip) + tail + "." };
}

/**
 * Crowd stats from a pool trades response (/onchain/networks/solana/pools/{pool}/trades).
 * Wallet = tx_from_address (the signer). Counted in code; nothing is inferred about intent.
 * @param {object} tradesBody
 */
export function crowdStats(tradesBody) {
  const list = (tradesBody?.data || []).map((t) => t.attributes || {}).filter((t) => t.tx_from_address);
  /** @type {Map<string,{w:string,v:number,b:number,s:number}>} */
  const by = new Map();
  let volume = 0;
  for (const t of list) {
    const v = num(t.volume_in_usd);
    volume += v;
    const e = by.get(t.tx_from_address) || { w: t.tx_from_address, v: 0, b: 0, s: 0 };
    e.v += v;
    if (t.kind === "buy") e.b++; else if (t.kind === "sell") e.s++;
    by.set(t.tx_from_address, e);
  }
  const wallets = [...by.values()].sort((a, b) => b.v - a.v);
  const top5 = wallets.slice(0, 5).reduce((s, w) => s + w.v, 0);
  const times = list.map((t) => new Date(t.block_timestamp).getTime()).filter(Number.isFinite);
  return {
    trades: list.length,
    wallets: wallets.length,
    top5Share: volume > 0 ? top5 / volume : wallets.length ? Math.min(1, 5 / wallets.length) : 0,
    bothSides: wallets.filter((w) => w.b > 0 && w.s > 0).length,
    volume,
    spanHours: times.length > 1 ? (Math.max(...times) - Math.min(...times)) / 36e5 : null,
    capped: list.length >= CROWD.sampleCap,
    dots: wallets.slice(0, CROWD.maxDots).map((w) => ({ ...w, v: Math.round(w.v * 100) / 100 })),
  };
}

/** @param {ReturnType<typeof crowdStats>|null} s @returns {"empty"|"party"|"packed"|null} */
export function crowdVerdict(s) {
  if (!s) return null;
  if (s.trades < CROWD.emptyMaxTrades || s.wallets < CROWD.emptyMaxWallets) return "empty";
  if (s.wallets < CROWD.partyMaxWallets || s.top5Share >= CROWD.partyTop5Share) return "party";
  return "packed";
}

/** Headline with real numbers, e.g. "300 trades. Only 19 wallets." @param {ReturnType<typeof crowdStats>} s */
export function headcountLine(s) {
  if (!s || s.trades === 0) return "No trades in the last 24 hours.";
  const t = s.trades.toLocaleString("en-US") + (s.trades === 1 ? " trade" : " trades");
  const w = s.wallets.toLocaleString("en-US") + (s.wallets === 1 ? " wallet" : " wallets");
  const v = crowdVerdict(s);
  if (v === "packed") return t + " from " + w + ".";
  if (v === "party" && s.wallets >= CROWD.partyMaxWallets) return t + ". The 5 busiest wallets made " + Math.round(s.top5Share * 100) + "% of the volume.";
  return t + ". Only " + w + ".";
}

/**
 * The crowd's effect on the door. Thin crowds flag (amber) and can narrow an open door,
 * never jam it; deep, listed assets get an info note only.
 * @param {ReturnType<typeof crowdStats>|null} s @param {boolean} established @returns {Flag|null}
 */
export function crowdFlag(s, established, widely = false) {
  const v = crowdVerdict(s);
  if (!v || v === "packed") return null;
  const level = established || (widely && v === "party") ? "info" : "amber";
  if (v === "empty") return { level, code: "crowd-empty", text: s.trades === 0 ? "Almost no trading: no trades on its main pool in the last 24 hours, so few buyers are around" : "Almost no trading: only " + s.trades + " trade" + (s.trades === 1 ? "" : "s") + " from " + s.wallets + " wallet" + (s.wallets === 1 ? "" : "s") + " on its main pool in 24 hours, so few buyers are around" };
  return { level, code: "crowd-party", text: s.wallets < CROWD.partyMaxWallets ? "Few traders: only " + s.wallets + " wallets traded its main pool in 24 hours, so the volume looks bigger than the crowd" : "Few traders: the 5 busiest wallets made " + Math.round(s.top5Share * 100) + "% of recent volume, so the volume looks bigger than the crowd" };
}

/**
 * Pick the token's main pool for the crowd check: the listed pool with the most 24 h volume.
 * Reported reserve is not used because some spoof pools report billions in liquidity.
 * @param {object|null} poolsBody raw token pools response @returns {{address:string,name:string}|null}
 */
export function pickMainPool(poolsBody) {
  const list = (poolsBody?.data || []).map((p) => p.attributes || {}).filter((a) => a.address);
  if (!list.length) return null;
  const best = [...list].sort((a, b) => num(b.volume_usd?.h24) - num(a.volume_usd?.h24) || num(b.reserve_in_usd) - num(a.reserve_in_usd))[0];
  return { address: best.address, name: best.name || "" };
}

/**
 * A live sell quote (Jupiter, to USDC) turned into an exit: what you'd receive and the
 * implied cost versus CoinGecko's value. Null when there is no usable quote.
 * @param {{ok:boolean,outUsd?:number}|null|undefined} quote @param {number} valueUsd
 */
export function quoteExit(quote, valueUsd) {
  const V = num(valueUsd);
  if (!quote || !quote.ok || V <= 0 || !Number.isFinite(Number(quote.outUsd))) return null;
  const receive = Math.max(0, num(quote.outUsd));
  return { slip: Math.max(0, 1 - receive / V), receive };
}

/**
 * @param {object} h raw balance row from /onchain/wallets/{address}/balances
 * @param {{info?: object|null, pools?: object|null}} [extra] raw token info and pools responses
 * @param {number} [now] epoch ms, for pool age
 * @returns {Holding}
 */
export function analyzeHolding(h, extra = {}, now = Date.now()) {
  const value = num(h.value_usd);
  const reserve = num(h.total_reserve_in_usd);
  const known = reserveKnown(h);
  const info = extra.info?.data?.attributes || null;
  const pools = (extra.pools?.data || []).map((p) => ({
    address: p.attributes?.address,
    name: p.attributes?.name,
    dex: p.relationships?.dex?.data?.id || null,
    reserveUsd: num(p.attributes?.reserve_in_usd),
    volume24: p.attributes?.volume_usd?.h24 != null ? num(p.attributes.volume_usd.h24) : null,
    createdAt: p.attributes?.pool_created_at || null,
  }));
  const oldest = pools.map((p) => p.createdAt).filter(Boolean).sort()[0];
  const ageDays = oldest ? (now - new Date(oldest).getTime()) / 864e5 : null;
  const model = h.token_type === "native" ? estimateExit(value, Math.max(reserve, 1e12)) : estimateExit(value, reserve);
  const q = quoteExit(extra.quote, value);
  const sellableAt2 = q && q.slip <= THRESHOLDS.walkMaxSlip ? Math.max(model.sellableAt2, value) : model.sellableAt2;
  // Where the easy-to-sell amount comes from: the pool-size model, or (when a live quote shows the whole position sells under 2%) the quote.
  const sellableBasis = q && q.slip <= THRESHOLDS.walkMaxSlip && value > model.sellableAt2 ? "quote" : "estimate";
  /** @type {ExitEstimate & {basis: "quote"|"estimate", model: {slip:number, receive:number}}} */
  const est = q
    ? { slip: q.slip, receive: q.receive, sellableAt2, openFraction: value > 0 ? Math.min(1, sellableAt2 / value) : 1, basis: "quote", model: { slip: model.slip, receive: model.receive } }
    : { ...model, basis: "estimate", model: { slip: model.slip, receive: model.receive } };
  const market = marketOf(h, info, pools, ageDays);
  const flags = buildFlags(h, info, ageDays, { widely: market.widely });
  if (extra.quote && !extra.quote.ok && extra.quote.reason === "no_route" && h.token_type !== "native") flags.unshift({ level: "red", code: "noroute", text: "Jupiter found no route to sell it for USDC right now" });
  const established = reserve >= THRESHOLDS.establishedReserveUsd && Boolean(info?.gt_verified || h.coingecko_coin_id) && !isImpostor(h);
  const stats = extra.crowd?.data ? crowdStats(extra.crowd) : null;
  const cf = crowdFlag(stats, established || h.token_type === "native", market.widely);
  if (cf) flags.push(cf);
  const refPrice = refPriceOf(h, extra.pools, est, extra.impliedPrice);
  if (refPrice.uncertain) flags.push({ level: "amber", code: "refprice", text: "Reference price uncertain: " + refPrice.why });
  // classify runs once every flag is in place, so the verdict and its reason see the reference-price check too.
  let { verdict, reason } = classify(est, flags);
  if (refPrice.uncertain && !flags.some((f) => f.level === "red") && est.basis === "quote") reason = "Reference price uncertain: " + refPrice.why + ". The dollar shortfall isn't shown as a firm number. A live Jupiter quote for all of it pays about $" + (est.receive >= 100 ? Math.round(est.receive).toLocaleString("en-US") : est.receive.toFixed(2)) + (verdict === "stuck" ? ", far below the reference." : ".");
  if (!known && !q && !flags.some((f) => f.level === "red")) {
    verdict = "unknown";
    reason = "Unknown: CoinGecko has no liquidity figure for this token and no live quote came back, so Egress can't tell if you could sell it.";
  }
  const dist = info?.holders?.distribution_percentage;
  const out = {
    address: h.address, symbol: h.symbol || "?", name: h.name || "", tokenType: h.token_type, decimals: h.decimals ?? null,
    value, reserve, reserveKnown: known, priceUsd: num(h.price_usd) || null, est, verdict, reason, flags,
    locksChecked: Boolean(info) || h.token_type === "native", sellableBasis, pools, ageDays,
    holders: dist ? { top10: num(dist.top_10), next10: num(dist["11_20"]), next20: num(dist["21_40"]), rest: num(dist.rest), updated: info.holders.last_updated || null, source: info.holders.source === "solana" ? "solana" : "coingecko", accounts: info.holders.accounts || null } : null,
    devHolding: info?.developer_holding_percentage != null ? num(info.developer_holding_percentage) : null,
    quote: extra.quote ? (extra.quote.ok ? { ok: true, outUsd: num(extra.quote.outUsd), priceImpactPct: extra.quote.priceImpactPct ?? null, route: extra.quote.route || null, self: Boolean(extra.quote.self), at: extra.quote.at || null } : { ok: false, reason: extra.quote.reason || "error", at: extra.quote.at || null }) : null,
    priceSource: h.price_source || null, pricePool: h.price_pool || null, market, refPrice,
    locks: { honeypot: info && info.is_honeypot != null && String(info.is_honeypot).toLowerCase() !== "unknown" ? yes(info.is_honeypot) : null, freeze: info && info.freeze_authority != null ? yes(info.freeze_authority) : null, mint: info && info.mint_authority != null ? yes(info.mint_authority) : null, verified: info ? Boolean(info.gt_verified) : null },
    // Where freeze and mint came from: CoinGecko token info, or the mint account on Solana when CoinGecko had null.
    lockSources: { freeze: info?.authority_source?.freeze === "solana" ? "solana" : "coingecko", mint: info?.authority_source?.mint === "solana" ? "solana" : "coingecko" }, tokenProgram: info?.token_program || null,
    crowd: stats ? { ...stats, verdict: crowdVerdict(stats), headline: headcountLine(stats), pool: extra.crowdPool || null, flagLevel: cf?.level || null } : extra.crowdError ? { error: true } : null,
  };
  out.safety = safetyOf(out);
  out.measures = measuresOf(out);
  out.recoverable = recoverableOf(out);
  out.evidence = evidenceOf(out);
  return out;
}

/**
 * Are the safety checks complete? Freeze authority, mint authority and the holder split must all have come back.
 * Missing is never counted as safe. The honeypot flag is left out because CoinGecko returns "unknown" for it on Solana tokens.
 * @param {{tokenType?:string, locksChecked?:boolean, locks?:{freeze?:boolean|null, mint?:boolean|null}, holders?:any}} h
 * @returns {{status: "complete"|"incomplete"|"notChecked", missing: string[]}}
 */
export function safetyOf(h) {
  if (h.tokenType === "native") return { status: "complete", missing: [] };
  if (!h.locksChecked) return { status: "notChecked", missing: [] };
  const missing = [];
  if (h.locks?.freeze == null) missing.push("freeze authority");
  if (h.locks?.mint == null) missing.push("mint authority");
  if (!h.holders) missing.push("holder distribution");
  return { status: missing.length ? "incomplete" : "complete", missing };
}

/**
 * Is this a deep, widely traded token? (see THRESHOLDS.widely*). Volume = the larger of CoinGecko's token-level 24 h
 * volume and the sum over its listed pools. @param {any} h @param {any} info @param {any[]} pools @param {number|null} ageDays
 */
export function marketOf(h, info, pools, ageDays) {
  const reserve = num(h.total_reserve_in_usd);
  const poolVol = pools.reduce((s, p) => s + (p.volume24 || 0), 0);
  const vol24 = Math.max(poolVol, num(h.volume_usd_h24)) || (pools.some((p) => p.volume24 != null) || h.volume_usd_h24 != null ? 0 : null);
  const listed = Boolean(info?.gt_verified || h.coingecko_coin_id);
  const established = reserve >= THRESHOLDS.establishedReserveUsd && listed && !isImpostor(h);
  const widely = h.token_type === "native" || established || (listed && !isImpostor(h) && reserve >= THRESHOLDS.widelyReserveUsd && (vol24 || 0) >= THRESHOLDS.widelyVolumeUsd && (ageDays == null || ageDays >= THRESHOLDS.widelyMinAgeDays));
  return { listed, established, widely, vol24, reserve: reserveKnown(h) ? reserve : null, ageDays };
}

/**
 * Which reference price the dollar values use, and whether it is in dispute. Uncertain when CoinGecko's token price and
 * its deepest pool's price differ by more than THRESHOLDS.refPriceGap, or when a live quote pays under half the
 * reference while the pool-size model says the sale should cost under 10% (the price, the pool figure or both are off).
 * @param {any} h raw row @param {any} poolsBody raw pools response @param {any} est
 */
export function refPriceOf(h, poolsBody, est, impliedPrice = null) {
  const used = h.token_type === "native" ? "token" : h.price_source === "pool" ? "pool" : "token";
  const pp = h.token_type === "native" ? null : poolPrice(poolsBody, h.address);
  const tokenPrice = used === "token" ? num(h.price_usd) || null : null;
  const out = { used, tokenPrice, poolPrice: pp ? pp.price : null, pool: pp ? pp.pool : h.price_pool || null, poolAddress: pp ? pp.poolAddress : null, impliedPrice: impliedPrice > 0 ? impliedPrice : null, impliedGap: null, gap: null, uncertain: false, why: "" };
  const ref = num(h.price_usd);
  if (out.impliedPrice && ref > 0) {
    out.impliedGap = Math.max(ref, out.impliedPrice) / Math.min(ref, out.impliedPrice) - 1;
    // Only a reference ABOVE what a real buy pays is disputed: paying more than the reference is ordinary buy cost.
    if (ref > out.impliedPrice * (1 + THRESHOLDS.refPriceGap)) { out.uncertain = true; out.why = "a live Jupiter buy quote implies a price of $" + out.impliedPrice.toPrecision(3) + ", " + pct(out.impliedGap) + " away from the $" + ref.toPrecision(3) + " reference"; }
  }
  if (tokenPrice && pp) {
    out.gap = Math.max(tokenPrice, pp.price) / Math.min(tokenPrice, pp.price) - 1;
    if (!out.uncertain && out.gap > THRESHOLDS.refPriceGap) { out.uncertain = true; out.why = "CoinGecko's token price and its deepest pool's price differ by " + pct(out.gap); }
  }
  if (!out.uncertain && est?.basis === "quote" && est.slip >= 0.5 && est.model && est.model.slip < THRESHOLDS.squeezeMaxSlip) {
    out.uncertain = true; out.why = "a live quote pays " + pct(est.slip) + " less than the reference while the pool size suggests under " + pct(THRESHOLDS.squeezeMaxSlip);
  }
  return out;
}

/** Reference used for the execution shortfall. */
export const REFERENCE_LABEL = "CoinGecko price × balance";

/**
 * The three measurements for one holding, kept apart. Only one drives the verdict (verdictMeasure).
 * @param {any} h analysed holding
 */
export function measuresOf(h) {
  const q = h.quote && h.quote.ok ? h.quote : null;
  const value = num(h.value);
  const executionShortfall = q && value > 0 ? { referenceUsd: value, proceedsUsd: num(q.outUsd), usd: value - num(q.outUsd), pct: (value - num(q.outUsd)) / value } : null;
  const jupiterPriceImpact = q && q.priceImpactPct != null && Number.isFinite(Number(q.priceImpactPct)) && !q.self ? Number(q.priceImpactPct) : null;
  const poolKnown = h.reserveKnown || h.tokenType === "native";
  const estimatedPoolImpact = poolKnown && h.est?.model ? { pct: h.est.model.slip, usd: value - h.est.model.receive } : null;
  const verdictMeasure = h.flags?.some((f) => f.level === "red") ? "flag" : executionShortfall ? "executionShortfall" : estimatedPoolImpact ? "estimatedPoolImpact" : null;
  return { reference: REFERENCE_LABEL, executionShortfall, jupiterPriceImpact, estimatedPoolImpact, verdictMeasure, uncertain: Boolean(h.refPrice?.uncertain) };
}

/**
 * What a holding adds to the recoverable total. One rule for every view: see lib/recoverable.js (recoverableOf).
 * @param {any} h
 */
export function sellTodayValue(h) {
  return (h.recoverable || recoverableOf(h)).usd;
}

/**
 * @param {object} balancesBody raw /onchain/wallets/{address}/balances response
 * @param {Record<string, {info?:object|null, pools?:object|null}>} [tokens] per-mint extras
 * @param {number} [now]
 */
export function analyzeWallet(balancesBody, tokens = {}, now = Date.now()) {
  const attr = balancesBody?.data?.attributes || {};
  const holdings = (attr.balances || [])
    .filter((h) => num(h.value_usd) >= THRESHOLDS.minHoldingUsd)
    .map((h) => analyzeHolding(h, tokens[h.address] || {}, now))
    .sort((a, b) => b.value - a.value);
  let total = 0, cleanExit = 0, unknownValue = 0;
  const counts = { walk: 0, squeeze: 0, stuck: 0, unknown: 0 };
  for (const h of holdings) {
    total += h.value;
    if (h.verdict === "walk" || h.verdict === "squeeze") cleanExit += Math.min(h.value, h.est.sellableAt2);
    if (h.verdict === "unknown") unknownValue += h.value;
    counts[h.verdict]++;
  }
  const gap = exitGap(holdings);
  // cleanExit (value sellable at under 2% impact) is kept for old saved snapshots only; the UI shows gap.recoverable.
  return { wallet: attr.wallet_address || null, total, cleanExit, sellToday: gap.recoverable, exitGap: gap, unknownValue, counts, holdings, quoted: holdings.filter((h) => h.est.basis === "quote").length, uncheckedLocks: holdings.filter((h) => !h.locksChecked).length };
}

/**
 * Summarise recent trades (CoinGecko token trades endpoint returns up to 300 recent trades).
 * @param {object} tradesBody @param {number} positionUsd
 */
export function summarizeTrades(tradesBody, positionUsd) {
  const list = (tradesBody?.data || []).map((t) => t.attributes || {});
  const sells = list.filter((t) => t.kind === "sell").map((t) => num(t.volume_in_usd)).sort((a, b) => a - b);
  const times = list.map((t) => new Date(t.block_timestamp).getTime()).filter(Number.isFinite);
  const spanHours = times.length > 1 ? (Math.max(...times) - Math.min(...times)) / 36e5 : null;
  const largestSell = sells.length ? sells[sells.length - 1] : 0;
  const medianSell = sells.length ? sells[Math.floor(sells.length / 2)] : 0;
  const position = num(positionUsd);
  let note;
  if (!list.length) note = "No recent trades returned for this token. Nobody is trading it right now.";
  else if (list.length >= 300 && spanHours != null && spanHours < 1) note = "This token trades so often that the last " + list.length + " trades span only " + Math.max(1, Math.round(spanHours * 3600)) + " seconds, so single-sell size says little here. Use the liquidity figure instead.";
  else if (!sells.length) note = "No sells among the recent trades returned.";
  else if (position <= largestSell) note = "Your position is no bigger than the largest recent sell, so the market has absorbed a sale this size lately.";
  else note = "Your position is " + (position / largestSell).toFixed(1) + "× the largest recent sell. Nobody has sold this much at once lately.";
  return { count: list.length, sells: sells.length, largestSell, medianSell, spanHours, note };
}
