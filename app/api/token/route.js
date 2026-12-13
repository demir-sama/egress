import { NextResponse } from "next/server";
import { tokenTrades, isSolanaAddress } from "../../../lib/coingecko";
import { checkRate } from "../../../lib/rate-limit";
import { log, shortAddr } from "../../../lib/log";

export const dynamic = "force-dynamic";

/** GET /api/token?address=<mint>&position=<usd> : recent-sell check for one holding. */
export async function GET(req) {
  const t0 = Date.now();
  const { searchParams } = new URL(req.url);
  const address = (searchParams.get("address") || "").trim().slice(0, 64);
  const position = Math.max(0, Math.min(1e12, Number(searchParams.get("position")) || 0));
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "Invalid token address." }, { status: 400 });
  const rate = checkRate(req);
  if (!rate.ok) return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429, headers: { "retry-after": String(rate.retryAfter) } });
  try {
    const r = await tokenTrades(address, position);
    log("info", "token.ok", { mint: shortAddr(address), source: r.source, ms: Date.now() - t0 });
    return NextResponse.json(r, { headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=1200" } });
  } catch (e) {
    log("warn", "token.failed", { mint: shortAddr(address), status: e?.status ?? null, ms: Date.now() - t0 });
    return NextResponse.json({ error: "Recent trades are unavailable right now." }, { status: 502 });
  }
}
