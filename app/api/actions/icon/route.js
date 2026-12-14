import { ImageResponse } from "next/og";

const COLORS = { walk: "#27ef8e", squeeze: "#fcba43", stuck: "#fd736f", none: "#27ef8e", door: "#27ef8e", unknown: "#adbcb3" };
const WORDS = { walk: "OPEN · easy to sell", squeeze: "NARROW · sell in pieces", stuck: "JAMMED · hard to sell", none: "NO REAL GAP", door: "EXIT CHECK", unknown: "CAN'T TELL" };

/** Blink icon: the exit sign plus a verdict word. Square PNG. */
export function GET(req) {
  const v = new URL(req.url).searchParams.get("v") || "door";
  const c = COLORS[v] || COLORS.door;
  const w = WORDS[v] || WORDS.door;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "#0b110e", color: "#edf2ed", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", background: "#27ef8e", color: "#03130b", fontSize: 72, fontWeight: 800, letterSpacing: 14, padding: "18px 36px", borderRadius: 8 }}>EGRESS</div>
        <div style={{ display: "flex", width: 260, height: 180, marginTop: 56, borderBottom: "10px solid " + c, position: "relative" }}>
          <div style={{ display: "flex", position: "absolute", left: 40, bottom: 0, width: 10, height: v === "stuck" ? 40 : v === "squeeze" ? 110 : 170, background: c, transform: "rotate(" + (v === "stuck" ? 0 : v === "squeeze" ? 35 : 60) + "deg)", transformOrigin: "bottom left" }} />
        </div>
        <div style={{ display: "flex", marginTop: 48, fontSize: 52, fontWeight: 800, color: c }}>{w}</div>
      </div>
    ),
    { width: 800, height: 800, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=86400" } },
  );
}
