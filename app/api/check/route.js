import { NextResponse } from "next/server";
import { checkToken, isSolanaAddress } from "../../../lib/coingecko";
import { checkRate } from "../../../lib/rate-limit";
import { cgStats, planSince } from "../../../lib/cg-client";
import { log, shortAddr } from "../../../lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/** GET /api/check?address=<mint>&usd=<amount> : exit check for a token before buying. */
export async function GET(req) {
  const t0 = Date.now();
  const { searchParams } = new URL(req.url);
  const address = (searchParams.get("address") || "").trim().slice(0, 64);
  const usd = Number(searchParams.get("usd"));
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "That doesn't look like a Solana token address." }, { status: 400 });
  if (!Number.isFinite(usd) || usd < 1 || usd > 10_000_000) return NextResponse.json({ error: "Enter an amount between $1 and $10,000,000." }, { status: 400 });
  const rate = checkRate(req);
  if (!rate.ok) return NextResponse.json({ error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  const before = cgStats();
  try {
    const r = await checkToken(address, usd);
    const plan = planSince(before);
    const after = cgStats();
    log("info", "check.ok", { mint: shortAddr(address), verdict: r.holding.verdict, plan, cgDemoCalls: after.demo - before.demo, cgAnalystCalls: after.pro - before.pro, ms: Date.now() - t0 });
    return NextResponse.json(r, { headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=1200", "x-egress-data-plan": plan } });
  } catch (e) {
    const status = e?.status;
    log("warn", "check.failed", { mint: shortAddr(address), status: status ?? null, ms: Date.now() - t0 });
    const error = status === 404 ? "CoinGecko has no Solana token at that address." : status === 429 ? "Our data provider is rate limiting us. Try again in a minute." : e?.message === "needs_key" ? "This needs a free CoinGecko Demo key on this copy of Egress." : e?.message === "missing_key" ? "Live token checks need a CoinGecko API key (a free Demo key works: coingecko.com/en/api)." : "We couldn't check that token just now. Try again.";
    return NextResponse.json({ error }, { status: status === 404 ? 404 : status === 429 ? 503 : 502 });
  }
}
