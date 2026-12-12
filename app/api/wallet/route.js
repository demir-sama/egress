import { NextResponse } from "next/server";
import { walletWithFallback, isSolanaAddress, DEMO_WALLET } from "../../../lib/coingecko";
import { checkRate } from "../../../lib/rate-limit";

export const dynamic = "force-dynamic";

/** GET /api/wallet?address=<solana address> | ?demo=1 */
export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const demo = searchParams.get("demo") === "1";
  const address = demo ? DEMO_WALLET : (searchParams.get("address") || "").trim();
  if (!isSolanaAddress(address)) {
    return NextResponse.json({ error: "That doesn't look like a Solana address. It should be 32 to 44 letters and numbers." }, { status: 400 });
  }
  const rate = checkRate(req);
  if (!rate.ok && !demo) {
    return NextResponse.json({ error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds, or open the demo wallet." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  }
  try {
    const result = await walletWithFallback(address);
    return NextResponse.json(result, { headers: { "cache-control": "private, max-age=30" } });
  } catch (e) {
    const status = e?.status;
    const error = status === 429
      ? "Coingecko is rate limiting us right now. Try again in a minute, or open the demo wallet."
      : status === 400 || status === 404
        ? "Coingecko couldn't find that wallet on Solana. Check the address and try again."
        : "We couldn't load that wallet just now. Try again, or open the demo wallet.";
    return NextResponse.json({ error }, { status: status === 429 ? 503 : 502 });
  }
}
