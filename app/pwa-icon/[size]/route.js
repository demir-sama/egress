import { ImageResponse } from "next/og";

/** GET /pwa-icon/192 | /pwa-icon/512[?maskable=1] : PNG app icons generated at the edge. */
export async function GET(req, { params }) {
  const { size: raw } = await params;
  const size = raw === "512" ? 512 : 192;
  const maskable = new URL(req.url).searchParams.get("maskable") === "1";
  const inner = maskable ? size * 0.62 : size * 0.86;
  return new ImageResponse((
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0B0F0D" }}>
        <div style={{ width: inner, height: inner, borderRadius: size * 0.18, background: "#19F28A", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="#0B0F0D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M13 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 21l2-7 3 2v5M8 12l3-3 3 2 3 1M11 14l-3 3" /></svg>
        </div>
      </div>
    ), { width: size, height: size, headers: { "cache-control": "public, max-age=604800, immutable" } });
}
