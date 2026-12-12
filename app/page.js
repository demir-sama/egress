"use client";
import { useEffect, useState } from "react";

const usd = (n) => n == null || !Number.isFinite(n) ? "n/a" : n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? "$" + Math.round(n).toLocaleString("en-US") : "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const pct = (x) => (x * 100 < 0.1 ? "<0.1" : (x * 100).toFixed(1)) + "%";
const DEMO = "8L2y55D11k63CAftvW7uMM2mBhtMxLoLnivG9uY2bt8j";
const LABEL = { walk: "Walk out", squeeze: "Squeeze through", stuck: "Stuck" };

function Door({ verdict, open, delay = 0 }) {
  const target = verdict === "stuck" ? 6 : verdict === "squeeze" ? Math.max(22, Math.min(55, open * 70)) : 82;
  const [angle, setAngle] = useState(0);
  useEffect(() => { const t = setTimeout(() => setAngle(target), 250 + delay); return () => clearTimeout(t); }, [target, delay]);
  const r = 46, rad = (angle * Math.PI) / 180;
  const x = 27 + r * Math.cos(-rad), y = 70 + r * Math.sin(-rad);
  return (
    <svg className={"door door-" + verdict} viewBox="0 0 120 92" aria-hidden="true">
      <path d="M2 70H27M73 70H118" className="wall" />
      <rect x="23" y="66" width="4" height="8" className="jamb" /><rect x="73" y="66" width="4" height="8" className="jamb" />
      <path d={"M73 70A46 46 0 0 0 " + (27 + r * Math.cos(-1.43)).toFixed(1) + " " + (70 + r * Math.sin(-1.43)).toFixed(1)} className="arc" />
      <line x1="27" y1="70" x2={x.toFixed(2)} y2={y.toFixed(2)} className="leaf" style={{ transition: "all 1.1s cubic-bezier(.2,.9,.25,1.15)" }} />
      <circle cx="27" cy="70" r="2.6" className="hinge" />
      {verdict === "stuck" && <path d="M44 52l12 12M56 52L44 64" className="xmark" />}
    </svg>
  );
}

function Holders({ h }) {
  if (!h.holders) return null;
  const parts = [["Top 10", h.holders.top10, "#FF5A4E"], ["11–20", h.holders.next10, "#FFB547"], ["21–40", h.holders.next20, "#C9D6CD"], ["Everyone else", h.holders.rest, "#2E3D35"]];
  return (
    <div className="holders">
      <div className="mini-k">Who holds the supply</div>
      <div className="bar" role="img" aria-label={"Top 10 wallets hold " + h.holders.top10.toFixed(0) + "% of supply"}>
        {parts.map(([k, v, col]) => <span key={k} style={{ width: Math.max(0, v) + "%", background: col }} />)}
      </div>
      <div className="bar-legend">{parts.map(([k, v, col]) => <span key={k}><i style={{ background: col }} />{k} {v.toFixed(0)}%</span>)}</div>
      {h.devHolding != null && h.devHolding > 0 && <div className="mini-note">Developer wallet holds {h.devHolding.toFixed(1)}%</div>}
    </div>
  );
}

function Trades({ h }) {
  const [t, setT] = useState(null);
  useEffect(() => {
    if (h.tokenType === "native") return;
    let live = true;
    fetch("/api/token?address=" + h.address + "&position=" + h.value).then((r) => r.json()).then((j) => live && setT(j)).catch(() => live && setT({ error: "Recent trades are unavailable right now." }));
    return () => { live = false; };
  }, [h.address, h.value, h.tokenType]);
  if (h.tokenType === "native") return null;
  if (!t) return <div className="trades"><div className="mini-k">Recent sells</div><div className="mini-note">Checking recent trades…</div></div>;
  if (t.error) return <div className="trades"><div className="mini-k">Recent sells</div><div className="mini-note">{t.error}</div></div>;
  return (
    <div className="trades">
      <div className="mini-k">Recent sells{t.source === "snapshot" ? " · recorded" : ""}</div>
      {t.sells > 0 && <div className="trade-row"><span>Largest single sell</span><b>{usd(t.largestSell)}</b></div>}
      {t.sells > 0 && <div className="trade-row"><span>Typical sell</span><b>{usd(t.medianSell)}</b></div>}
      <div className="mini-note">{t.note} Based on the last {t.count} trades{t.spanHours != null ? " over " + (t.spanHours < 1 / 60 ? Math.max(1, Math.round(t.spanHours * 3600)) + " s" : t.spanHours < 1 ? Math.round(t.spanHours * 60) + " min" : t.spanHours.toFixed(1) + " h") : ""}.</div>
    </div>
  );
}

function Card({ h, i, defaultOpen }) {
  const [openPanel, setOpenPanel] = useState(Boolean(defaultOpen));
  return (
    <article className={"card v-" + h.verdict} style={{ animationDelay: i * 60 + "ms" }}>
      <button className="card-main" onClick={() => setOpenPanel(!openPanel)} aria-expanded={openPanel}>
        <Door verdict={h.verdict} open={h.est.openFraction} delay={i * 90} />
        <div className="card-body">
          <div className="row"><span className="sym">{h.symbol}</span><span className="val">{usd(h.value)}</span></div>
          <div className={"verdict tag-" + h.verdict}>{LABEL[h.verdict]}</div>
          <p className="reason">{h.reason}</p>
        </div>
      </button>
      {openPanel && (
        <div className="detail">
          <dl>
            <div><dt>If you sold it all now</dt><dd>~{usd(h.est.receive)} back ({pct(h.est.slip)} lost to price impact, est.)</dd></div>
            <div><dt>Sellable at ≤2% cost</dt><dd>{h.est.sellableAt2 >= h.value ? "All of it" : usd(h.est.sellableAt2)}</dd></div>
            <div><dt>Liquidity, all pools</dt><dd>{usd(h.reserve)}</dd></div>
            {h.ageDays != null && <div><dt>Oldest pool</dt><dd>{h.ageDays < 1 ? "under a day" : Math.round(h.ageDays) + " days"}</dd></div>}
          </dl>
          <Holders h={h} />
          <Trades h={h} />
          {h.flags.length > 0 && <ul className="flags">{h.flags.map((f, k) => <li key={k} className={"flag-" + f.level}>{f.text}</li>)}</ul>}
          {h.pools.length > 0 && (
            <table className="pools"><thead><tr><th>Pool</th><th>DEX</th><th>Liquidity</th></tr></thead>
              <tbody>{h.pools.slice(0, 4).map((p) => <tr key={p.address}><td><a href={"https://www.geckoterminal.com/solana/pools/" + p.address} target="_blank" rel="noreferrer">{p.name}</a></td><td>{p.dex}</td><td>{usd(p.reserveUsd)}</td></tr>)}</tbody></table>
          )}
          <p className="mint">Mint <code>{h.address}</code></p>
        </div>
      )}
    </article>
  );
}

export default function Home() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const [wallet, setWallet] = useState(null);
  const [copied, setCopied] = useState(false);
  const [openSym, setOpenSym] = useState(null);

  async function run(q, label) {
    setState({ status: "loading", label });
    try {
      const r = await fetch("/api/wallet?" + q);
      const j = await r.json().catch(() => ({ error: "Unexpected response." }));
      if (!r.ok || j.error) return setState({ status: "error", error: j.error || "Something went wrong." });
      setState({ status: "done", data: j });
      try { const u = new URL(window.location.href); u.search = q.startsWith("demo") ? "?demo=1" : "?address=" + j.wallet; window.history.replaceState(null, "", u); } catch {}
      setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch { setState({ status: "error", error: "Network problem. Try again, or open the demo wallet." }); }
  }

  async function connect() {
    const p = (typeof window !== "undefined") && (window.phantom?.solana || window.solflare || window.backpack || window.solana);
    if (!p) return setState({ status: "error", error: "No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or paste an address." });
    try {
      const res = await p.connect();
      const pk = (res?.publicKey || p.publicKey)?.toString();
      if (!pk) throw new Error();
      setWallet(pk); setAddress(pk); run("address=" + pk, "your wallet");
    } catch { setState({ status: "error", error: "Wallet connection was cancelled." }); }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("open")) setOpenSym(q.get("open").toLowerCase());
    if (q.get("demo") === "1") run("demo=1", "the demo wallet");
    else if (q.get("address")) { setAddress(q.get("address")); run("address=" + encodeURIComponent(q.get("address")), "that wallet"); }
  }, []);

  const d = state.data;
  return (
    <main>
      <header className="top">
        <div className="brand"><span className="exit-sign"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 21l2-7 3 2v5M8 12l3-3 3 2 3 1M11 14l-3 3" /></svg>EGRESS</span></div>
        <nav><a href="https://github.com/demir-sama/egress" target="_blank" rel="noreferrer">Source</a></nav>
      </header>

      <section className="hero">
        <p className="eyebrow">Exit check for Solana wallets</p>
        <h1>Before you hold it,<br />know if you can leave.</h1>
        <p className="lede">Every token in a wallet becomes a door. Open means you can sell all of it for under 2% in price impact. A narrow door means you'd have to leave in pieces. A jammed door means you're stuck.</p>
        <form className="ask" onSubmit={(e) => { e.preventDefault(); run("address=" + encodeURIComponent(address.trim()), "that wallet"); }}>
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Paste a Solana wallet address" aria-label="Solana wallet address" spellCheck={false} />
          <button type="submit" className="btn primary" disabled={!address.trim()}>Check exits</button>
        </form>
        <div className="alt">
          <button className="btn ghost" onClick={() => run("demo=1", "the demo wallet")}>Try the demo wallet</button>
          <button className="btn ghost" onClick={connect}>{wallet ? "Connected " + wallet.slice(0, 4) + "…" + wallet.slice(-4) : "Connect wallet"}</button>
        </div>
        <p className="fine">Read-only: Egress only reads your public address. It never asks you to sign.</p>
      </section>

      {state.status === "loading" && <section className="status"><div className="spinner" />Walking the corridors of {state.label}…</section>}
      {state.status === "error" && <section className="status err">{state.error} <button className="link" onClick={() => run("demo=1", "the demo wallet")}>Open demo wallet</button></section>}

      {state.status === "done" && d && (
        <section id="results" className="results">
          <div className="summary">
            <div><span className="k">Wallet</span><span className="v mono">{d.wallet?.slice(0, 6)}…{d.wallet?.slice(-6)}</span></div>
            <div><span className="k">Holdings over $1</span><span className="v">{d.holdings.length}</span></div>
            <div><span className="k">Total value</span><span className="v">{usd(d.total)}</span></div>
            <div className="big"><span className="k">You could leave with</span><span className="v green">{usd(d.cleanExit)}</span><span className="sub">at ≤2% price impact, today</span></div>
          </div>
          <div className="legend">
            <span className="tag-walk">● {d.counts.walk} walk out</span><span className="tag-squeeze">● {d.counts.squeeze} squeeze through</span><span className="tag-stuck">● {d.counts.stuck} stuck</span>
            {d.holdings.length > 0 && <span className="actions"><a className="src share" href={"/api/card?" + (d.wallet === DEMO ? "demo=1" : "address=" + d.wallet)} target="_blank" rel="noreferrer">Share card</a>
            <button className="src copy" onClick={() => { navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Link copied" : "Copy link"}</button></span>}
            <span className={"src " + d.source}>{d.source === "live" ? "Live data" : "Recorded snapshot · " + new Date(d.capturedAt).toUTCString().slice(5, 22) + " UTC"}</span>
          </div>
          <div className="grid">{d.holdings.map((h, i) => <Card key={h.address + i} h={h} i={i} defaultOpen={Boolean(openSym) && (h.address?.toLowerCase().startsWith(openSym) || (openSym.length < 12 && h.symbol?.toLowerCase() === openSym))} />)}</div>
          {d.holdings.length === 0 && (
            <div className="empty">
              <svg viewBox="0 0 240 120" aria-hidden="true"><path d="M10 100H230M10 100V20H230V100" className="wall" /><path d="M100 100V60h40v40" className="arc" /></svg>
              <h3>An empty room, no doors to check.</h3>
              <p>This wallet holds nothing worth over $1 on Solana. Try another address, or open the demo wallet.</p>
              <button className="btn ghost" onClick={() => run("demo=1", "the demo wallet")}>Open the demo wallet</button>
            </div>
          )}
          <footer className="attrib">
            <span>Data provided by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Coingecko</a></span>
            <span>On-chain data provided by <a href="https://www.geckoterminal.com" target="_blank" rel="noreferrer">GeckoTerminal</a></span>
            <span className="note">Price impact is an estimate from total pool liquidity (constant-product approximation). Not financial advice.</span>
          </footer>
        </section>
      )}

      <section className="how">
        <h2>How the doors are drawn</h2>
        <ol>
          <li><b>Holdings</b> come from Coingecko's onchain wallet balances for Solana, with each token's total liquidity.</li>
          <li><b>Exit cost</b> estimates how much price would move if you sold the whole position into that liquidity.</li>
          <li><b>Locks</b> come from GeckoTerminal token data: freeze and mint authority, honeypot flags, holder concentration, pool age, and impostor tickers.</li>
        </ol>
      </section>
      <footer className="foot">Built by Demir · <a href="https://github.com/demir-sama/egress">demir-sama/egress</a> · MIT</footer>
    </main>
  );
}
