import { ImageResponse } from "next/og";
import { walletWithFallback, isSolanaAddress, DEMO_WALLET } from "../../../lib/coingecko";
import { prebuyCheck } from "../../../lib/prebuy-data";
import { parseAmount, LIGHT } from "../../../lib/prebuy";

export const dynamic = "force-dynamic";

const C = { bg: "#0A0E0C", ink: "#E8F0EA", mute: "#8A9A90", green: "#19F28A", amber: "#FFB547", red: "#FF5A4E", grey: "#9AA8A0" };
const usd = (n) => n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? "$" + Math.round(n).toLocaleString("en-US") : "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Share card: door counts and paper vs exit value. Never renders the wallet address. */
export async function GET(req) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("buy")) return buyCard(searchParams.get("buy"), parseAmount(searchParams.get("usd")) ?? 500);
  const demo = searchParams.get("demo") === "1";
  const address = demo ? DEMO_WALLET : (searchParams.get("address") || "").trim();
  let d = null;
  if (isSolanaAddress(address)) { try { d = await walletWithFallback(address); } catch {} }
  const doors = d ? d.holdings.slice(0, 7) : [];
  const col = { walk: C.green, squeeze: C.amber, stuck: C.red, unknown: C.grey };
  const word = { walk: "OPEN", squeeze: "NARROW", stuck: "JAMMED", unknown: "UNKNOWN" };
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.ink, padding: 64, fontFamily: "sans-serif",
        backgroundImage: "linear-gradient(#16201B 1px, transparent 1px), linear-gradient(90deg, #16201B 1px, transparent 1px)", backgroundSize: "48px 48px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", background: C.green, color: "#04140B", fontWeight: 800, letterSpacing: 6, fontSize: 28, padding: "8px 18px", borderRadius: 6 }}>EGRESS</div>
          <div style={{ display: "flex", color: C.mute, fontSize: 24 }}>Exit check for Solana wallets</div>
        </div>
        {d ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 30 }}>
            <div style={{ display: "flex", fontSize: 34, color: C.mute }}>{usd(d.total) + " on paper"}</div>
            <div style={{ display: "flex", fontSize: 96, fontWeight: 800, color: C.green, lineHeight: 1.05 }}>{"about " + usd(d.exitGap?.recoverable ?? d.sellToday ?? 0)}</div>
            <div style={{ display: "flex", fontSize: 30, color: C.mute }}>if you sell today</div>
            <div style={{ display: "flex", gap: 34, marginTop: 22, fontSize: 30 }}>
              <div style={{ display: "flex", color: C.green }}>{d.counts.walk + " open"}</div>
              <div style={{ display: "flex", color: C.amber }}>{d.counts.squeeze + " narrow"}</div>
              <div style={{ display: "flex", color: C.red }}>{d.counts.stuck + " jammed"}</div>
              {d.counts.unknown > 0 && <div style={{ display: "flex", color: C.grey }}>{d.counts.unknown + " unknown"}</div>}
            </div>
            <div style={{ display: "flex", gap: 14, marginTop: 22 }}>
              {doors.map((h, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 136, padding: "10px 0", border: "2px solid " + col[h.verdict], borderRadius: 8 }}>
                  <div style={{ display: "flex", fontSize: 22, fontWeight: 800 }}>{(h.symbol || "?").slice(0, 7)}</div>
                  <div style={{ display: "flex", fontSize: 16, color: col[h.verdict] }}>{word[h.verdict]}</div>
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
        <div style={{ display: "flex", marginTop: "auto", color: C.mute, fontSize: 20 }}>Data by CoinGecko API · On-chain data provided by GeckoTerminal · Quotes by Jupiter · egress-exit.vercel.app</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}

/** Share card for a "check before you buy" link. Only numbers from the check itself. */
async function buyCard(mint, V) {
  let r = null;
  if (isSolanaAddress(mint)) { try { r = await prebuyCheck(mint, V); } catch {} }
  const col = { green: C.green, amber: C.amber, red: C.red, grey: C.grey }[r?.light || "grey"];
  const rt = r?.roundTrip;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.ink, padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", background: C.green, color: "#04140B", fontWeight: 800, letterSpacing: 6, fontSize: 28, padding: "8px 18px", borderRadius: 6 }}>EGRESS</div>
          <div style={{ display: "flex", color: C.mute, fontSize: 24 }}>Check the exit before you buy</div>
        </div>
        {r && rt ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 40 }}>
            <div style={{ display: "flex", fontSize: 34, color: C.mute }}>{"Put " + usd(rt.put) + " into " + r.symbol}</div>
            <div style={{ display: "flex", fontSize: 92, fontWeight: 800, color: col, lineHeight: 1.05 }}>{"get back ~" + usd(Math.round(rt.getBack * 100) / 100)}</div>
            <div style={{ display: "flex", fontSize: 32, color: C.mute, marginTop: 8 }}>{"if you sold today" + (r.holding?.refPrice?.uncertain ? "" : " · " + (Math.max(0, rt.lostPct) * 100).toFixed(1) + "% gone getting in and out")}</div>
            {r.holding?.refPrice?.uncertain && <div style={{ display: "flex", fontSize: 28, color: C.amber, marginTop: 16 }}>Price data conflicts, so other sizes can't be estimated.</div>}
            <div style={{ display: "flex", fontSize: 40, fontWeight: 800, color: col, marginTop: 30 }}>{LIGHT[r.light].label}</div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 90 }}>
            <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05 }}>Thinking of buying?</div>
            <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05, color: C.green }}>Check the exit first.</div>
          </div>
        )}
        <div style={{ display: "flex", marginTop: "auto", color: C.mute, fontSize: 20 }}>Data by CoinGecko API · Quotes by Jupiter · egress-exit.vercel.app</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
