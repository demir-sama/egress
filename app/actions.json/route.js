import { NextResponse } from "next/server";
import { ACTION_HEADERS } from "../../lib/actions";

/** /actions.json: maps site URLs to the Egress Action so links unfurl as Blinks. */
export function GET() {
  return NextResponse.json({
    rules: [
      { pathPattern: "/check", apiPath: "/api/actions/exit-check" },
      { pathPattern: "/check/**", apiPath: "/api/actions/exit-check" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  }, { headers: ACTION_HEADERS });
}
export function OPTIONS() { return new Response(null, { status: 204, headers: ACTION_HEADERS }); }
