"use client";
/**
 * Anonymous token watch. The list lives in this browser; the mint is added to Egress's shared daily check list
 * (no account, nothing about you stored). Alerts show in the app only.
 */
import { useEffect, useState } from "react";
import { alertFor, costAt } from "../lib/history";
import { LABEL, pct } from "./format";

const KEY = "egress:tokens", SEEN = "egress:tokenseen:";
const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const readTokens = () => get(KEY, []);
const writeTokens = (l) => { set(KEY, l.slice(0, 20)); window.dispatchEvent(new Event("egress:tokens")); };
export const DAILY_NOTE = "Egress's server checks each watched token about once a day (Vercel Cron, give or take an hour). It is not real-time.";
const MEASURE = { executionShortfall: "execution shortfall", estimatedPoolImpact: "estimated pool impact", noRoute: "no route" };

/** @param {string} iso */
export function ago(iso) {
  if (!iso) return "not checked yet";
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? m + " min ago" : m < 48 * 60 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " days ago";
}

/** One-line trend text with its measurement name. @param {any} t */
export function trendText(t) {
  if (!t) return "";
  if (t.direction === "unknown") return t.why;
  if (t.measure === "noRoute") return "Harder to exit: " + t.why;
  if (t.from == null) return "Easier to exit: " + t.why;
  const pts = Math.abs(t.delta * 100).toFixed(2) + " pts";
  const what = MEASURE[t.measure] + " for a $1,000 sale";
  if (t.direction === "steady") return "Steady: " + what + " moved " + pts + " (" + pct(t.from) + " → " + pct(t.to) + ")";
  return (t.direction === "harder" ? "Harder to exit: " : "Easier to exit: ") + what + " " + (t.direction === "harder" ? "up " : "down ") + pts + " (" + pct(t.from) + " → " + pct(t.to) + ")";
}

/** @param {{ mint: string, symbol?: string }} props */
export function TokenWatchButton({ mint, symbol }) {
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setOn(readTokens().some((t) => t.mint === mint)); }, [mint]);
  if (!mint || mint === "11111111111111111111111111111111") return null;
  async function toggle() {
    if (on) { writeTokens(readTokens().filter((t) => t.mint !== mint)); setOn(false); setMsg("Removed from your token watchlist."); return; }
    writeTokens([{ mint, symbol: symbol || null, added: new Date().toISOString() }, ...readTokens().filter((t) => t.mint !== mint)]);
    setOn(true); setBusy(true); setMsg("Adding to the daily check…");
    try {
      const r = await fetch("/api/watch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mint }) });
      const j = await r.json().catch(() => ({}));
      setMsg(r.ok ? (j.added ? "Watching. First check saved; next checks about once a day." : "Watching. Already on the daily check.") : (j.error || "Saved in this browser; the daily check couldn't add it right now."));
    } catch { setMsg("Saved in this browser; the daily check couldn't add it right now."); }
    setBusy(false);
  }
  return (
    <div className="tw-btn">
      <button className="btn ghost sm" onClick={toggle} aria-pressed={on} disabled={busy}>{on ? "Watching token ✓" : "Watch this token"}</button>
      {msg && <span className="mini" role="status">{msg}</span>}
      {on && <a className="mini" href={"/history/" + mint}>Exit history</a>}
    </div>
  );
}

/** Home-page token watchlist: last checked, verdict changes, easier/harder trend, in-app alerts. */
export function TokenWatchlist() {
  const [list, setList] = useState([]);
  const [data, setData] = useState({});
  const [state, setState] = useState("idle");
  const [, tick] = useState(0);
  useEffect(() => {
    const load = () => setList(readTokens());
    load(); window.addEventListener("egress:tokens", load);
    return () => window.removeEventListener("egress:tokens", load);
  }, []);
  useEffect(() => {
    if (!list.length) return;
    setState("loading");
    fetch("/api/watch?mints=" + list.map((t) => t.mint).join(","), { cache: "no-store" }).then((r) => r.json()).then((j) => {
      setData(Object.fromEntries((j.tokens || []).map((t) => [t.mint, t]))); setState(j.error ? "error" : "ok");
    }).catch(() => setState("error"));
  }, [list]);
  const alerts = list.map((t) => { const d = data[t.mint]; return d?.latest ? { t, d, a: alertFor(d.latest, get(SEEN + t.mint, null)) } : null; }).filter((x) => x && x.a);
  const markSeen = (d) => { const c = costAt(d.latest, 1000); set(SEEN + d.mint, { id: d.latest.id, verdict: d.latest.verdict, cost: c.value, kind: c.kind }); tick((n) => n + 1); };
  useEffect(() => { // first sight of a token: remember it so later changes can be shown
    for (const d of Object.values(data)) if (d?.latest && !get(SEEN + d.mint, null)) markSeen(d);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <details className="watch more-tools" id="token-watch" open={list.length ? true : undefined}>
      <summary><span>Token watch and exit history</span><span className="mini">{list.length ? " · " + list.length + " watched" : ""}</span></summary>
      <p className="mini-note">{DAILY_NOTE} Alerts show here, in the app only: no emails or push messages. No account needed; your list stays in this browser.</p>
      {!list.length && <p className="mini-note">Not watching any token yet. Check a token or open a wallet, then press "Watch this token".</p>}
      {alerts.length > 0 && <div className="tw-alerts" role="status">
        {alerts.map(({ t, d, a }) => (
          <p key={t.mint}><b>{d.symbol || t.symbol || "Token"}</b>{" "}
            {a.type === "verdict" ? <>changed from <b>{LABEL[a.from]}</b> to <b>{LABEL[a.to]}</b></> : <>{MEASURE[a.measure]} for a $1,000 sale moved from {pct(a.from)} to {pct(a.to)}</>}
            {" "}since you last looked (checked {ago(d.lastChecked)}). <button className="link-x sm" onClick={() => markSeen(d)}>Mark as seen</button></p>
        ))}
      </div>}
      {list.length > 0 && <ul className="watch-list tw-list">
        {list.map((t) => {
          const d = data[t.mint];
          return (
            <li key={t.mint}>
              <a className="watch-open" href={"/history/" + t.mint}>
                <b>{d?.symbol || t.symbol || t.mint.slice(0, 4) + "…"}</b>
                {d?.latest ? <span className={"chip chip-sm t-" + d.latest.verdict}>{LABEL[d.latest.verdict]}</span> : <span className="mini">{state === "loading" ? "Loading…" : "no check yet"}</span>}
              </a>
              <span className="watch-state">
                <span className="mini">{d?.latest ? "Verdict for a $1,000 sale · " : ""}Last checked {d ? ago(d.lastChecked) : "…"}{d?.changes?.length ? " · " + d.changes.length + " verdict change" + (d.changes.length > 1 ? "s" : "") : ""}</span>
                {d?.trend && <span className={"mini tw-trend t-" + d.trend.direction}>{trendText(d.trend)}</span>}
              </span>
              <button className="link-x" aria-label={"Stop watching " + (d?.symbol || t.symbol || "token")} onClick={() => writeTokens(readTokens().filter((x) => x.mint !== t.mint))}>×</button>
            </li>
          );
        })}
      </ul>}
      {state === "error" && <p className="mini-note t-amber">History is unavailable right now. Your list is safe in this browser.</p>}
    </details>
  );
}
