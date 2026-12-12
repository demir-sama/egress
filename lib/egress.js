// Egress engine: turns Coingecko onchain data into an exit verdict per holding.
// All numbers come from Coingecko API / GeckoTerminal responses. Slippage is an ESTIMATE
// using a constant-product approximation over the token's total reserve across pools.

const CANONICAL = {
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  SOL: "So11111111111111111111111111111111111111112",
};

export function estimateExit(valueUsd, reserveUsd) {
  const V = Math.max(0, valueUsd || 0);
  const T = Math.max(0, (reserveUsd || 0) / 2); // token side of the pools
  if (T <= 0) return { slip: 1, receive: 0, sellableAt2: 0, openFraction: 0 };
  const slip = V / (T + V); // average execution shortfall for selling all at once
  const sellableAt2 = (0.02 * T) / 0.98; // USD you can sell with <=2% shortfall
  return { slip, receive: V * (1 - slip), sellableAt2, openFraction: V > 0 ? Math.min(1, sellableAt2 / V) : 1 };
}

function yes(v) { return typeof v === "string" ? v.toLowerCase() === "yes" : v === true; }

export function analyzeHolding(h, extra = {}) {
  const value = Number(h.value_usd) || 0;
  const reserve = Number(h.total_reserve_in_usd) || 0;
  const est = estimateExit(value, reserve);
  const info = extra.info?.data?.attributes || null;
  const pools = (extra.pools?.data || []).map((p) => ({
    address: p.attributes?.address,
    name: p.attributes?.name,
    dex: p.relationships?.dex?.data?.id || null,
    reserveUsd: Number(p.attributes?.reserve_in_usd) || 0,
    createdAt: p.attributes?.pool_created_at || null,
    volume24h: Number(p.attributes?.volume_usd?.h24) || 0,
  }));
  const flags = [];
  const sym = (h.symbol || "").toUpperCase();
  if (CANONICAL[sym] && h.token_type !== "native" && h.address !== CANONICAL[sym] && !(sym === "SOL")) {
    flags.push({ level: "red", text: "Impostor: uses the " + sym + " name but is not the real " + sym + " mint" });
  }
  // Established, verified assets with deep liquidity (e.g. regulated stablecoins keep a freeze
  // authority by design) get these as informational notes instead of exit blockers.
  const established = reserve >= 5e6 && (info?.gt_verified || h.coingecko_coin_id);
  const soft = (lvl) => (established ? "info" : lvl);
  if (info) {
    if (yes(info.is_honeypot)) flags.push({ level: "red", text: "Flagged as a honeypot (buys work, sells may not)" });
    if (yes(info.freeze_authority)) flags.push({ level: soft("red"), text: established ? "Issuer keeps a freeze authority (normal for regulated stablecoins)" : "Issuer can still freeze holders' tokens" });
    if (yes(info.mint_authority)) flags.push({ level: soft("amber"), text: "Issuer can still mint more supply" });
    const top10 = Number(info.holders?.distribution_percentage?.top_10);
    if (Number.isFinite(top10) && top10 >= 50) flags.push({ level: soft("amber"), text: "Top 10 wallets hold " + top10.toFixed(0) + "% of supply" });
    if (info.gt_verified) flags.push({ level: "ok", text: "GT Verified token" });
  }
  if (reserve < 1000) flags.push({ level: "red", text: "Under $1,000 of liquidity across all pools" });
  const oldest = pools.map((p) => p.createdAt).filter(Boolean).sort()[0];
  const ageDays = oldest ? (Date.now() - new Date(oldest).getTime()) / 864e5 : null;
  if (ageDays !== null && ageDays < 7) flags.push({ level: "amber", text: "Oldest pool is under 7 days old" });

  const red = flags.some((f) => f.level === "red");
  const amber = flags.some((f) => f.level === "amber");
  let verdict = "walk";
  if (red || est.slip > 0.10) verdict = "stuck";
  else if (amber || est.slip > 0.02) verdict = "squeeze";

  const pct = (x) => (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";
  let reason;
  if (verdict === "walk") reason = "Selling all of it would cost about " + pct(est.slip) + " in price impact.";
  else if (verdict === "squeeze") reason = est.slip > 0.02
    ? "Selling all at once would cost about " + pct(est.slip) + ". Leave in smaller pieces."
    : "The pools can take it, but: " + flags.find((f) => f.level === "amber").text.toLowerCase() + ".";
  else reason = red ? flags.find((f) => f.level === "red").text + "." : "Selling all at once would cost about " + pct(est.slip) + " of its value.";

  return {
    address: h.address, symbol: h.symbol, name: h.name, tokenType: h.token_type,
    value, reserve, priceUsd: Number(h.price_usd) || null, change24h: Number(h.h24_price_change_percentage),
    image: info?.image_url || null, est, verdict, reason, flags, pools, ageDays,
    gtScore: info?.gt_score ?? null,
    holders: info?.holders?.distribution_percentage ? {
      top10: Number(info.holders.distribution_percentage.top_10) || 0,
      next10: Number(info.holders.distribution_percentage["11_20"]) || 0,
      next20: Number(info.holders.distribution_percentage["21_40"]) || 0,
      rest: Number(info.holders.distribution_percentage.rest) || 0,
      updated: info.holders.last_updated || null,
    } : null,
    devHolding: info?.developer_holding_percentage != null ? Number(info.developer_holding_percentage) : null,
  };
}

export function analyzeWallet(balancesBody, tokens = {}) {
  const attr = balancesBody?.data?.attributes || {};
  const holdings = (attr.balances || [])
    .filter((h) => Number(h.value_usd) >= 1)
    .map((h) => analyzeHolding(h, tokens[h.address] || {}))
    .sort((a, b) => b.value - a.value);
  const total = holdings.reduce((s, h) => s + h.value, 0);
  const cleanExit = holdings.reduce((s, h) => s + (h.verdict === "stuck" ? 0 : Math.min(h.value, h.est.sellableAt2)), 0);
  const counts = { walk: 0, squeeze: 0, stuck: 0 };
  holdings.forEach((h) => counts[h.verdict]++);
  return { wallet: attr.wallet_address, total, cleanExit, counts, holdings };
}

// Summarise recent trades (as returned by Coingecko's token trades endpoint, up to 300 most recent).
export function summarizeTrades(tradesBody, positionUsd) {
  const list = (tradesBody?.data || []).map((t) => t.attributes || {});
  const sells = list.filter((t) => t.kind === "sell").map((t) => Number(t.volume_in_usd) || 0).sort((a, b) => a - b);
  const times = list.map((t) => new Date(t.block_timestamp).getTime()).filter(Number.isFinite);
  const spanHours = times.length > 1 ? (Math.max(...times) - Math.min(...times)) / 36e5 : null;
  const largestSell = sells.length ? sells[sells.length - 1] : 0;
  const medianSell = sells.length ? sells[Math.floor(sells.length / 2)] : 0;
  const position = Number(positionUsd) || 0;
  let note;
  if (!list.length) note = "No recent trades returned for this token. Nobody is trading it right now.";
  else if (list.length >= 300 && spanHours != null && spanHours < 1) note = "This token trades so often that the last " + list.length + " trades span only " + Math.max(1, Math.round(spanHours * 3600)) + " seconds, so single-sell size says little here. Use the liquidity figure instead.";
  else if (!sells.length) note = "No sells among the recent trades returned.";
  else if (position <= largestSell) note = "Your position is no bigger than the largest recent sell, so the market has absorbed a sale this size lately.";
  else note = "Your position is " + (position / largestSell).toFixed(1) + "× the largest recent sell. Nobody has sold this much at once lately.";
  return { count: list.length, sells: sells.length, largestSell, medianSell, spanHours, note };
}
