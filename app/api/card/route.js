import { ImageResponse } from "next/og";
import { walletWithFallback, isSolanaAddress, DEMO_WALLET } from "../../../lib/coingecko";

export const dynamic = "force-dynamic";

const C = { bg: "#0A0E0C", ink: "#E8F0EA", mute: "#8A9A90", green: "#19F28A", amber: "#FFB547", red: "#FF5A4E", line: "#1E2A24" };
const usd = (n) => n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? "$" + Math.round(n).toLocaleString("en-US") : "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const demo = searchParams.get("demo") === "1";
  const address = demo ? DEMO_WALLET : (searchParams.get("address") || "").trim();
  let d = null;
  if (isSolanaAddress(address)) { try { d = await walletWithFallback(address); } catch {} }
  const doors = d ? d.holdings.slice(0, 7) : [];
  const col = { walk: C.green, squeeze: C.amber, stuck: C.red };
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.ink, padding: 64, fontFamily: "sans-serif",
        backgroundImage: "linear-gradient(#16201B 1px, transparent 1px), linear-gradient(90deg, #16201B 1px, transparent 1px)", backgroundSize: "48px 48px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", background: C.green, color: "#04140B", fontWeight: 800, letterSpacing: 6, fontSize: 28, padding: "8px 18px", borderRadius: 6 }}>EGRESS</div>
          <div style={{ display: "flex", color: C.mute, fontSize: 24 }}>{d ? d.wallet.slice(0, 6) + "…" + d.wallet.slice(-6) : "Exit check for Solana wallets"}</div>
        </div>
        {d ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
            <div style={{ display: "flex", fontSize: 30, color: C.mute }}>You could leave with</div>
            <div style={{ display: "flex", fontSize: 104, fontWeight: 800, color: C.green, lineHeight: 1.05 }}>{usd(d.cleanExit)}</div>
            <div style={{ display: "flex", fontSize: 30, color: C.mute }}>{"of " + usd(d.total) + ", at up to 2% price impact"}</div>
            <div style={{ display: "flex", gap: 34, marginTop: 22, fontSize: 30 }}>
              <div style={{ display: "flex", color: C.green }}>{d.counts.walk + " walk out"}</div>
              <div style={{ display: "flex", color: C.amber }}>{d.counts.squeeze + " squeeze through"}</div>
              <div style={{ display: "flex", color: C.red }}>{d.counts.stuck + " stuck"}</div>
            </div>
            <div style={{ display: "flex", gap: 14, marginTop: 22 }}>
              {doors.map((h, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 136, padding: "10px 0", border: "2px solid " + col[h.verdict], borderRadius: 8 }}>
                  <div style={{ display: "flex", fontSize: 22, fontWeight: 800 }}>{(h.symbol || "?").slice(0, 7)}</div>
                  <div style={{ display: "flex", fontSize: 16, color: col[h.verdict] }}>{h.verdict === "walk" ? "OPEN" : h.verdict === "squeeze" ? "NARROW" : "JAMMED"}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 90 }}>
            <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05 }}>Before you hold it,</div>
            <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05 }}>know if you can leave.</div>
            <div style={{ display: "flex", fontSize: 30, color: C.mute, marginTop: 28 }}>Every token in your wallet becomes a door: open, narrow or jammed.</div>
          </div>
        )}
        <div style={{ display: "flex", marginTop: "auto", color: C.mute, fontSize: 20 }}>Data provided by Coingecko · On-chain data provided by GeckoTerminal · egress-exit.vercel.app</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
