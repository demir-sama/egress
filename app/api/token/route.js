import { NextResponse } from "next/server";
import { tokenTrades, isSolanaAddress } from "../../../lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const address = (searchParams.get("address") || "").trim();
  const position = Number(searchParams.get("position")) || 0;
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "Invalid token address." }, { status: 400 });
  try {
    return NextResponse.json(await tokenTrades(address, position));
  } catch {
    return NextResponse.json({ error: "Recent trades are unavailable right now." }, { status: 502 });
  }
}
