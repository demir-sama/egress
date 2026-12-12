import { NextResponse } from "next/server";
import { liveWallet, seededWallet, isSolanaAddress, DEMO_WALLET } from "../../../lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const demo = searchParams.get("demo") === "1";
  const address = demo ? DEMO_WALLET : (searchParams.get("address") || "").trim();
  if (!isSolanaAddress(address)) {
    return NextResponse.json({ error: "That doesn't look like a Solana address. It should be 32 to 44 letters and numbers." }, { status: 400 });
  }
  try {
    const result = await liveWallet(address);
    return NextResponse.json({ source: "live", fetchedAt: new Date().toISOString(), ...result });
  } catch (e) {
    if (address === DEMO_WALLET) {
      return NextResponse.json({ source: "snapshot", note: "Live data was unavailable, so this is the recorded snapshot.", ...seededWallet() });
    }
    const msg = String(e?.message || e);
    return NextResponse.json({ error: msg.includes("429") ? "Coingecko is rate limiting us. Try again in a minute, or open the demo wallet." : "We couldn't load that wallet just now. Try again, or open the demo wallet." }, { status: 502 });
  }
}
