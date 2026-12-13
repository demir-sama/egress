import { NextResponse } from "next/server";
import { walletWithFallback, sampleWallet, isSolanaAddress, DEMO_WALLET } from "../../../lib/coingecko";
import { cgStats, planSince } from "../../../lib/cg-client";
import { checkRate } from "../../../lib/rate-limit";
import { log, shortAddr } from "../../../lib/log";
import { isSolName, resolveSolName } from "../../../lib/sns";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET /api/wallet?address=<solana address> | ?demo=1 | ?demo=1&sample=1 (recorded snapshot only, instant) */
export async function GET(req) {
  const t0 = Date.now();
  const rid = req.headers.get("x-vercel-id") || crypto.randomUUID();
  const { searchParams } = new URL(req.url);
  const demo = searchParams.get("demo") === "1";
  const raw = (searchParams.get("address") || "").trim().slice(0, 64);
  let solName = null;
  let address = demo ? DEMO_WALLET : raw;
  if (!demo && isSolName(raw)) {
    const hit = await resolveSolName(raw);
    if (!hit) return NextResponse.json({ error: "Couldn't find a wallet for " + raw.toLowerCase() + ". Check the name, or paste the address." }, { status: 404 });
    address = hit; solName = raw.toLowerCase();
  }
  if (!isSolanaAddress(address)) {
    log("info", "wallet.invalid", { rid });
    return NextResponse.json({ error: "That doesn't look like a Solana address or .sol name. An address is 32 to 44 letters and numbers." }, { status: 400 });
  }
  // The recorded sample, instantly: the demo shows it while live data loads, and keeps it if live data fails.
  if (demo && searchParams.get("sample") === "1") {
    return NextResponse.json(sampleWallet("Showing the recorded sample while live data loads."), { headers: { "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400", "x-egress-data-plan": "snapshot" } });
  }
  const rate = checkRate(req, { cost: demo ? 0 : 1 });
  if (!rate.ok && !demo) {
    log("warn", "wallet.rate_limited", { rid, scope: rate.scope });
    return NextResponse.json({ error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds, or open the demo wallet." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  }
  const before = cgStats();
  try {
    const result = await walletWithFallback(address);
    const plan = result.source === "snapshot" ? "snapshot" : planSince(before);
    const after = cgStats();
    log("info", "wallet.ok", { rid, wallet: shortAddr(address), demo, source: result.source, tier: result.tier, plan, cgDemoCalls: after.demo - before.demo, cgAnalystCalls: after.pro - before.pro, cgCacheHits: after.cacheHits - before.cacheHits, holdings: result.holdings.length, ms: Date.now() - t0 });
    // Public onchain data: let the CDN share it so repeat visits cost no CoinGecko credits (Demo plan is about 10,000 a month).
    const cc = result.source === "live" ? (demo ? "public, s-maxage=1800, stale-while-revalidate=86400" : "public, s-maxage=300, stale-while-revalidate=600") : "private, max-age=30";
    return NextResponse.json(solName ? { ...result, solName } : result, { headers: { "cache-control": cc, "x-egress-data-plan": plan } });
  } catch (e) {
    const status = e?.status;
    log("error", "wallet.failed", { rid, wallet: shortAddr(address), status: status ?? null, reason: String(e?.message || e).slice(0, 80), ms: Date.now() - t0 });
    const error = e?.message === "missing_key"
      ? "Live wallet checks need a CoinGecko API key (a free Demo key works: coingecko.com/en/api). The demo wallet still works."
      : status === 429
        ? "Our data provider is rate limiting us right now. Try again in a minute, or open the demo wallet."
        : status === 400 || status === 404
          ? "CoinGecko couldn't find that wallet on Solana. Check the address and try again."
          : "We couldn't load that wallet just now. Try again, or open the demo wallet.";
    return NextResponse.json({ error }, { status: status === 429 ? 503 : 502 });
  }
}
