import { NextResponse } from "next/server";
import { tokenTrades, isSolanaAddress } from "../../../lib/coingecko";
import { checkRate } from "../../../lib/rate-limit";

export const dynamic = "force-dynamic";

/** GET /api/token?address=<mint>&position=<usd> : recent-sell check for one holding. */
export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const address = (searchParams.get("address") || "").trim();
  const position = Number(searchParams.get("position")) || 0;
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "Invalid token address." }, { status: 400 });
  if (!checkRate(req).ok) return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
  try {
    return NextResponse.json(await tokenTrades(address, position), { headers: { "cache-control": "private, max-age=30" } });
  } catch {
    return NextResponse.json({ error: "Recent trades are unavailable right now." }, { status: 502 });
  }
}
