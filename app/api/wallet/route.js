import { NextResponse } from "next/server";
import { walletWithFallback, isSolanaAddress, DEMO_WALLET } from "../../../lib/coingecko";
import { checkRate } from "../../../lib/rate-limit";
import { log, shortAddr } from "../../../lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET /api/wallet?address=<solana address> | ?demo=1 */
export async function GET(req) {
  const t0 = Date.now();
  const rid = req.headers.get("x-vercel-id") || crypto.randomUUID();
  const { searchParams } = new URL(req.url);
  const demo = searchParams.get("demo") === "1";
  const address = demo ? DEMO_WALLET : (searchParams.get("address") || "").trim().slice(0, 64);
  if (!isSolanaAddress(address)) {
    log("info", "wallet.invalid", { rid });
    return NextResponse.json({ error: "That doesn't look like a Solana address. It should be 32 to 44 letters and numbers." }, { status: 400 });
  }
  const rate = checkRate(req, { cost: demo ? 0 : 1 });
  if (!rate.ok && !demo) {
    log("warn", "wallet.rate_limited", { rid, scope: rate.scope });
    return NextResponse.json({ error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds, or open the demo wallet." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  }
  try {
    const result = await walletWithFallback(address);
    log("info", "wallet.ok", { rid, wallet: shortAddr(address), demo, source: result.source, tier: result.tier, holdings: result.holdings.length, ms: Date.now() - t0 });
    return NextResponse.json(result, { headers: { "cache-control": "private, max-age=30" } });
  } catch (e) {
    const status = e?.status;
    log("error", "wallet.failed", { rid, wallet: shortAddr(address), status: status ?? null, reason: String(e?.message || e).slice(0, 80), ms: Date.now() - t0 });
    const error = e?.message === "missing_key"
      ? "Live checks are paused right now. The demo wallet still works."
      : status === 429
        ? "Our data provider is rate limiting us right now. Try again in a minute, or open the demo wallet."
        : status === 400 || status === 404
          ? "Coingecko couldn't find that wallet on Solana. Check the address and try again."
          : "We couldn't load that wallet just now. Try again, or open the demo wallet.";
    return NextResponse.json({ error }, { status: status === 429 ? 503 : 502 });
  }
}
