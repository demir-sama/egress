import { ImageResponse } from "next/og";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export default function AppleIcon() {
  const s = 180; const inner = 180;
  return new ImageResponse((
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0B0F0D" }}>
        <div style={{ width: inner, height: inner, borderRadius: s * 0.18, background: "#19F28A", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width={s * 0.5} height={s * 0.5} viewBox="0 0 24 24" fill="none" stroke="#0B0F0D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M13 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 21l2-7 3 2v5M8 12l3-3 3 2 3 1M11 14l-3 3" /></svg>
        </div>
      </div>
    ), size);
}
