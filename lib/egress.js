/**
 * Egress exit engine.
 *
 * Pure functions only: no network, no globals, no clock reads (pass "now").
 * Input is raw Coingecko API / GeckoTerminal JSON; output is plain objects for the UI.
 * Price impact is an ESTIMATE: constant-product approximation over the token's total
 * reserve across all pools (aggregators route across pools, so total reserve is the
 * relevant depth). Concentrated-liquidity pools can differ; the UI says so.
 */

/** @typedef {"walk" | "squeeze" | "stuck"} Verdict */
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

/** Verdict thresholds, exported so the README and tests share one source of truth. */
export const THRESHOLDS = Object.freeze({
  walkMaxSlip: 0.02,      // full exit at <= 2% estimated impact
  squeezeMaxSlip: 0.10,   // above 10% is stuck
  minLiquidityUsd: 1000,  // under this, stuck
  establishedReserveUsd: 5e6, // deep + verified assets get authority flags as info
  concentrationPct: 50,   // top-10 holders share that triggers a warning
  youngPoolDays: 7,
  minHoldingUsd: 1,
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
const pct = (x) => (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";

/**
 * Estimate the cost of selling a whole position into a pool side of reserve/2.
 * @param {number} valueUsd @param {number} reserveUsd @returns {ExitEstimate}
 */
export function estimateExit(valueUsd, reserveUsd) {
  const V = Math.max(0, num(valueUsd));
  const T = Math.max(0, num(reserveUsd) / 2);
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
export function buildFlags(h, info, ageDays) {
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
    if (Number.isFinite(top10) && top10 >= THRESHOLDS.concentrationPct) flags.push({ level: soft("amber"), code: "concentration", text: "Top 10 wallets hold " + top10.toFixed(0) + "% of supply" });
    if (info.gt_verified) flags.push({ level: "ok", code: "verified", text: "GT Verified token" });
  }
  if (h.token_type !== "native" && reserve < THRESHOLDS.minLiquidityUsd) flags.push({ level: "red", code: "thin", text: "Under $1,000 of liquidity across all pools" });
  if (ageDays !== null && ageDays < THRESHOLDS.youngPoolDays) flags.push({ level: "amber", code: "young", text: "Oldest pool is under 7 days old" });
  return flags;
}

/**
 * Turn an estimate and flags into a verdict with a plain-language reason.
 * @param {ExitEstimate} est @param {Flag[]} flags @returns {{verdict: Verdict, reason: string}}
 */
export function classify(est, flags) {
  const red = flags.find((f) => f.level === "red");
  const amber = flags.find((f) => f.level === "amber");
  if (red) return { verdict: "stuck", reason: red.text + "." };
  if (est.slip > THRESHOLDS.squeezeMaxSlip) return { verdict: "stuck", reason: "Selling all at once would cost about " + pct(est.slip) + " of its value." };
  if (est.slip > THRESHOLDS.walkMaxSlip) return { verdict: "squeeze", reason: "Selling all at once would cost about " + pct(est.slip) + ". Leave in smaller pieces." };
  if (amber) return { verdict: "squeeze", reason: "The pools can take it, but: " + amber.text.charAt(0).toLowerCase() + amber.text.slice(1) + "." };
  return { verdict: "walk", reason: "Selling all of it would cost about " + pct(est.slip) + " in price impact." };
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
  const info = extra.info?.data?.attributes || null;
  const pools = (extra.pools?.data || []).map((p) => ({
    address: p.attributes?.address,
    name: p.attributes?.name,
    dex: p.relationships?.dex?.data?.id || null,
    reserveUsd: num(p.attributes?.reserve_in_usd),
    createdAt: p.attributes?.pool_created_at || null,
  }));
  const oldest = pools.map((p) => p.createdAt).filter(Boolean).sort()[0];
  const ageDays = oldest ? (now - new Date(oldest).getTime()) / 864e5 : null;
  const est = h.token_type === "native" ? estimateExit(value, Math.max(reserve, 1e12)) : estimateExit(value, reserve);
  const flags = buildFlags(h, info, ageDays);
  const { verdict, reason } = classify(est, flags);
  const dist = info?.holders?.distribution_percentage;
  return {
    address: h.address, symbol: h.symbol || "?", name: h.name || "", tokenType: h.token_type,
    value, reserve, priceUsd: num(h.price_usd) || null, est, verdict, reason, flags,
    locksChecked: Boolean(info) || h.token_type === "native", pools, ageDays,
    holders: dist ? { top10: num(dist.top_10), next10: num(dist["11_20"]), next20: num(dist["21_40"]), rest: num(dist.rest), updated: info.holders.last_updated || null } : null,
    devHolding: info?.developer_holding_percentage != null ? num(info.developer_holding_percentage) : null,
  };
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
  let total = 0, cleanExit = 0;
  const counts = { walk: 0, squeeze: 0, stuck: 0 };
  for (const h of holdings) {
    total += h.value;
    if (h.verdict !== "stuck") cleanExit += Math.min(h.value, h.est.sellableAt2);
    counts[h.verdict]++;
  }
  return { wallet: attr.wallet_address || null, total, cleanExit, counts, holdings, uncheckedLocks: holdings.filter((h) => !h.locksChecked).length };
}

/**
 * Summarise recent trades (Coingecko token trades endpoint returns up to 300 recent trades).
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
