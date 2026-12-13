/**
 * Evidence behind every verdict: one row per signal with its value, threshold, source and result. Pure (no I/O).
 * Rules: missing data is shown as "missing" and never counts as a pass; thin liquidity is a sell-side problem,
 * never called malicious.
 */
import { THRESHOLDS, CROWD, topAmber } from "./egress.js";
import { LABELS } from "./labels.js";

/** @typedef {"red"|"amber"|"info"|"pass"|"missing"} Result */
/** @typedef {{ id: string, signal: string, value: string, threshold: string, source: string, result: Result, note: string, drives?: boolean, link?: { label: string, href: string } | null }} EvidenceRow */

const pct = (x) => (x * 100 < 0.1 && x > 0 ? "<0.1" : (x * 100).toFixed(1)) + "%";
const money = (n) => n == null || !Number.isFinite(n) ? "Unknown" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? "$" + Math.round(n).toLocaleString("en-US") : "$" + n.toFixed(2);
const price = (n) => n == null ? "—" : "$" + (n >= 1 ? n.toFixed(4) : n.toPrecision(4));
export const SOLSCAN = { token: (m) => "https://solscan.io/token/" + m, account: (a) => "https://solscan.io/account/" + a };
const MISSING = "Missing: not counted as safe.";

/** Which signal decided the verdict (same order as classify). @param {any} h */
export function verdictDriver(h) {
  const red = h.flags.find((f) => f.level === "red");
  if (red) return red.code;
  if (h.verdict === "unknown") return "liquidity";
  if (h.est.slip > THRESHOLDS.walkMaxSlip) return "cost";
  const amber = topAmber(h.flags);
  return amber ? amber.code : "cost";
}

/** @param {any} h analysed holding @returns {EvidenceRow[]} */
export function evidenceOf(h) {
  const flag = (code) => h.flags.find((f) => f.code === code) || null;
  const native = h.tokenType === "native";
  const rows = [];
  const res = (f) => (f ? f.level : "pass");
  // 1. cost to sell
  const m = h.measures;
  if (m?.executionShortfall && h.refPrice?.uncertain) {
    rows.push({ id: "cost", signal: "Execution shortfall (sell it all)", value: "Uncertain · a live quote pays " + money(m.executionShortfall.proceedsUsd) + (m.jupiterPriceImpact != null ? " · Jupiter price impact " + pct(m.jupiterPriceImpact) : ""), threshold: "Open ≤ 2% · Narrow ≤ 10% · Jammed above", source: "Jupiter quote vs CoinGecko price", result: m.executionShortfall.pct > THRESHOLDS.squeezeMaxSlip ? "red" : "amber", note: "The reference price is disputed, so the shortfall against it isn't shown as a firm number. Against the reference used it would be " + pct(Math.max(0, m.executionShortfall.pct)) + "." });
  } else if (m?.executionShortfall) {
    const s = m.executionShortfall;
    rows.push({ id: "cost", signal: "Execution shortfall (sell it all)", value: pct(Math.max(0, s.pct)) + " · " + money(Math.max(0, s.usd)) + (m.jupiterPriceImpact != null ? " · Jupiter price impact " + pct(m.jupiterPriceImpact) : ""), threshold: "Open ≤ 2% · Narrow ≤ 10% · Jammed above", source: "Jupiter quote vs CoinGecko price", result: s.pct > THRESHOLDS.squeezeMaxSlip ? "red" : s.pct > THRESHOLDS.walkMaxSlip ? "amber" : "pass", note: "Reference: " + m.reference + ". Jupiter price impact is shown for comparison only." });
  } else if (m?.estimatedPoolImpact && h.verdict !== "unknown") {
    const e = m.estimatedPoolImpact;
    rows.push({ id: "cost", signal: "Estimated pool impact (sell it all)", value: pct(e.pct) + " · " + money(e.usd), threshold: "Open ≤ 2% · Narrow ≤ 10% · Jammed above", source: "Egress model on CoinGecko liquidity", result: e.pct > THRESHOLDS.squeezeMaxSlip ? "red" : e.pct > THRESHOLDS.walkMaxSlip ? "amber" : "pass", note: "No live quote for this holding, so the pool-size model is used." });
  } else rows.push({ id: "cost", signal: "Cost to sell", value: "Unknown", threshold: "Open ≤ 2% · Narrow ≤ 10% · Jammed above", source: "Jupiter / CoinGecko", result: "missing", note: MISSING });
  // 2. route
  const q = h.quote;
  rows.push(q?.ok ? { id: "route", signal: "Sell route to USDC", value: q.self ? "Already USDC" : "Found" + (q.route ? " via " + q.route : ""), threshold: "A route must exist", source: "Jupiter", result: "pass", note: "" }
    : q && q.reason === "no_route" ? { id: "route", signal: "Sell route to USDC", value: "No route", threshold: "A route must exist", source: "Jupiter", result: "red", note: flag("noroute")?.text || "" }
    : { id: "route", signal: "Sell route to USDC", value: q ? "Quote failed (" + q.reason + ")" : "Not asked", threshold: "A route must exist", source: "Jupiter", result: "missing", note: q ? MISSING : "Live quotes cover the 10 largest holdings. " + MISSING });
  // 3. liquidity
  if (!native) rows.push(h.reserveKnown
    ? { id: "liquidity", signal: LABELS.tokenLiquidity, value: money(h.reserve), threshold: "≥ " + money(THRESHOLDS.minLiquidityUsd), source: "CoinGecko token total", result: res(flag("thin")), note: (flag("thin") ? "Too little to sell into. Thin is not the same as malicious. " : "") + "This is CoinGecko's token-level total, not the sum of the pool table. The table lists each pool's own total." }
    : { id: "liquidity", signal: LABELS.tokenLiquidity, value: "Unknown", threshold: "≥ " + money(THRESHOLDS.minLiquidityUsd), source: "CoinGecko", result: "missing", note: MISSING + (h.verdict === "unknown" ? " With no quote either, the door is Unknown." : "") });
  // 4. reference price
  const rp = h.refPrice;
  if (rp && !native) rows.push({ id: "refprice", signal: "Reference price", value: (rp.used === "pool" ? "Deepest pool " + price(rp.poolPrice) : "CoinGecko token " + price(rp.tokenPrice)) + (rp.used === "token" && rp.poolPrice != null ? " · pool " + price(rp.poolPrice) + (rp.gap != null ? " (gap " + pct(rp.gap) + ")" : "") : "") + (rp.impliedPrice != null ? " · a real buy pays " + price(rp.impliedPrice) : ""), threshold: "Gap ≤ " + pct(THRESHOLDS.refPriceGap), source: "CoinGecko token + pool prices", result: rp.uncertain ? "amber" : rp.poolPrice == null && rp.used === "token" ? "missing" : rp.used === "pool" ? "info" : "pass", note: rp.uncertain ? "Reference price uncertain: " + rp.why + ". Dollar values and the shortfall rest on this price, so the door can't be Open." : rp.used === "pool" ? "CoinGecko has no token-level price, so the deepest pool's price is used." : rp.poolPrice == null ? "No pool price to cross-check. " + MISSING : "", link: rp.poolAddress ? { label: rp.pool || "pool", href: SOLSCAN.account(rp.poolAddress) } : null });
  if (!native) {
    // 5. impostor
    rows.push({ id: "impostor", signal: "Ticker matches the real mint", value: flag("impostor") ? "No: copies " + String(h.symbol).toUpperCase() : "Yes or not a copied ticker", threshold: "Known tickers must use the real mint", source: "Egress list of real mints", result: res(flag("impostor")), note: "" });
    // 6-8. locks
    const L = h.locks || {};
    const SRC = h.lockSources || {};
    const lock = (id, label, val, f, why = "", chain = false) => ({ id, signal: label, value: val == null ? "Unknown" : val ? "Yes" : "No", threshold: "No", source: chain ? "Solana on-chain (mint account" + (h.tokenProgram === "token-2022" ? ", Token-2022" : h.tokenProgram === "spl-token" ? ", SPL Token" : "") + ")" : "CoinGecko token info", result: val == null ? "missing" : val ? res(f) : "pass", note: val == null ? (why ? why + " " : "") + MISSING : chain ? "CoinGecko returned no value, so Egress read the token's mint account on Solana directly." + (f ? " " + f.text : "") : f ? f.text : "" });
    rows.push(lock("honeypot", "Honeypot flag", L.honeypot, flag("honeypot"), "CoinGecko returned \"unknown\" for this on every Solana token we checked, so it doesn't count toward Safety checks."));
    rows.push(lock("freeze", "Freeze authority", L.freeze, flag("freeze"), "CoinGecko returned no value for it, and the Solana read didn't answer.", SRC.freeze === "solana"));
    rows.push(lock("mint", "Mint authority", L.mint, flag("mint"), "CoinGecko returned no value for it, and the Solana read didn't answer.", SRC.mint === "solana"));
    // 9. holders
    const c = flag("concentration");
    rows.push(h.holders ? { id: "concentration", signal: "Top 10 holders' share", value: h.holders.top10.toFixed(0) + "%", threshold: "Warn at ≥ " + THRESHOLDS.concentrationPct + "% (≥ " + THRESHOLDS.widelyConcentrationPct + "% for deep, widely traded tokens)", source: h.holders.source === "solana" ? "Solana on-chain (20 largest token accounts + supply)" : "CoinGecko holders", result: res(c), note: c ? c.text : "" }
      : { id: "concentration", signal: "Top 10 holders' share", value: "Unknown", threshold: "Warn at ≥ " + THRESHOLDS.concentrationPct + "%", source: "CoinGecko holders", result: "missing", note: MISSING });
    // 10. age
    const oldest = (h.pools || []).filter((p) => p.createdAt).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
    rows.push(h.ageDays != null ? { id: "young", signal: "Oldest pool's age", value: Math.round(h.ageDays) + " days", threshold: "Warn under " + THRESHOLDS.youngPoolDays + " days", source: "CoinGecko pools", result: res(flag("young")), note: "", link: oldest?.address ? { label: oldest.name || "pool", href: SOLSCAN.account(oldest.address) } : null }
      : { id: "young", signal: "Oldest pool's age", value: "Unknown", threshold: "Warn under " + THRESHOLDS.youngPoolDays + " days", source: "CoinGecko pools", result: "missing", note: MISSING });
  }
  // 11. crowd
  const cr = h.crowd, cf = h.flags.find((f) => f.code.startsWith("crowd"));
  rows.push(cr && !cr.error ? { id: "crowd", signal: "Crowd on the main pool (24 h)", value: cr.trades + " trades · " + cr.wallets + " wallets · top 5 made " + Math.round(cr.top5Share * 100) + "%", threshold: "Almost none: < " + CROWD.emptyMaxTrades + " trades or < " + CROWD.emptyMaxWallets + " wallets · Few: < " + CROWD.partyMaxWallets + " wallets or top 5 ≥ " + Math.round(CROWD.partyTop5Share * 100) + "%", source: "CoinGecko pool trades", result: cf ? cf.level : "pass", note: cf ? cf.text : "", link: cr.pool?.address ? { label: cr.pool.name || "main pool", href: SOLSCAN.account(cr.pool.address) } : null }
    : { id: "crowd", signal: "Crowd on the main pool (24 h)", value: "Unknown", threshold: "Few traders warns", source: "CoinGecko pool trades", result: "missing", note: MISSING });
  // 12. depth tier
  const mk = h.market;
  if (mk && !native) rows.push({ id: "tier", signal: "Deep and widely traded", value: (mk.widely ? "Yes" : "No") + " · " + money(mk.reserve) + " across all pools · " + (mk.vol24 == null ? "volume unknown" : money(mk.vol24) + " traded in 24 h") + " · " + (mk.listed ? "listed" : "not listed"), threshold: "Listed, ≥ $1M in pools, ≥ $1M a day, 30+ days old", source: "CoinGecko", result: "info", note: mk.widely ? "Holder concentration under 90% and a busy-wallet crowd count as context, not warnings." : "" });
  const d = verdictDriver(h);
  for (const r of rows) if (r.id === d || (d === "noroute" && r.id === "route") || (d === "thin" && r.id === "liquidity") || (d.startsWith("crowd") && r.id === "crowd")) r.drives = true;
  return rows;
}
