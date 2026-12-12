import { NextResponse } from "next/server";
import { currentTier } from "../../../lib/cg-client";

export const dynamic = "force-dynamic";

/** GET /api/health : uptime probe. Reports the data tier, never any key material. */
export function GET() {
  const tier = currentTier();
  return NextResponse.json({ ok: true, tier, live: tier !== "none", time: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
}
