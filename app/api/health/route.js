import { NextResponse } from "next/server";
import { currentTier, cgStats } from "../../../lib/cg-client";

export const dynamic = "force-dynamic";

/** GET /api/health : uptime probe. Reports the data plan and per-instance call counters, never any key material. */
export function GET() {
  const tier = currentTier();
  return NextResponse.json({ ok: true, tier, plan: tier === "demo" ? "demo (free)" : tier === "pro" ? "analyst" : "none", live: tier !== "none", cg: cgStats(), time: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
}
