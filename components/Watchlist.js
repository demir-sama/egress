"use client";
/** Home-page watchlist: re-check saved wallets, see which doors moved, share the list. */
import { useEffect, useState } from "react";
import { readWatch, writeWatch, readSnap, writeSnap, readPrefs, writePrefs } from "./watch-store";
import { snapshotOf, diffSnapshots } from "../lib/watch";
import { short, usd } from "./format";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** @param {string} title @param {string} body */
async function notify(title, body) {
  try {
    if (Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification(title, { body, icon: "/pwa-icon/192", tag: "egress-moves" });
    else new Notification(title, { body, icon: "/pwa-icon/192" });
  } catch {}
}

/** @param {{ onOpen: (address: string) => void }} props */
export function Watchlist({ onOpen, defaultOpen = false }) {
  const [list, setList] = useState([]);
  const [status, setStatus] = useState({});
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState({ notify: false });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const load = () => setList(readWatch());
    load(); setPrefs(readPrefs());
    window.addEventListener("egress:watch", load);
    return () => window.removeEventListener("egress:watch", load);
  }, []);

  async function checkAll(silent = false) {
    setBusy(true);
    let movedTotal = 0; const names = [];
    for (const w of readWatch()) {
      setStatus((s) => ({ ...s, [w.address]: { state: "checking" } }));
      try {
        const r = await fetch("/api/wallet?address=" + w.address);
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error || "failed");
        const next = snapshotOf(j);
        const diff = diffSnapshots(readSnap(w.address), next);
        writeSnap(w.address, next);
        movedTotal += diff.moved.length; if (diff.moved.length) names.push(short(w.address));
        setStatus((s) => ({ ...s, [w.address]: { state: "done", diff, snap: next } }));
      } catch (e) {
        setStatus((s) => ({ ...s, [w.address]: { state: "error", error: String(e.message || e) } }));
      }
      await sleep(700);
    }
    setBusy(false);
    if (movedTotal && (prefs.notify || silent)) notify("Egress: " + movedTotal + " door" + (movedTotal > 1 ? "s" : "") + " moved", "In " + names.join(", ") + ". Open Egress to see which.");
  }

  // While the app is open with alerts on, re-check every 30 minutes.
  useEffect(() => {
    if (!prefs.notify || !list.length) return;
    const id = setInterval(() => { if (!busy) checkAll(true); }, 30 * 60_000);
    return () => clearInterval(id);
  }, [prefs.notify, list.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleNotify() {
    if (!("Notification" in window)) return setPrefs({ notify: false });
    if (!prefs.notify) {
      const p = await Notification.requestPermission();
      const next = { notify: p === "granted" }; setPrefs(next); writePrefs(next);
    } else { const next = { notify: false }; setPrefs(next); writePrefs(next); }
  }

  const share = () => { const u = new URL(window.location.origin); u.searchParams.set("watch", list.map((w) => w.address).join(",")); navigator.clipboard?.writeText(u.toString()); setCopied(true); setTimeout(() => setCopied(false), 1600); };

  return (
    <details className="watch more-tools" id="watchlist" open={defaultOpen || undefined}>
      <summary><span id="watch-h">Watchlist and alerts</span><span className="mini">{list.length ? " · " + list.length + " saved" : ""}</span></summary>
      {!list.length ? <p className="mini-note">You are not watching any wallet yet. Check a wallet, then press "Watch". Egress can re-check saved wallets and tell you when a door moves. Saved in this browser only.</p> : <>
      <div className="watch-head">
        <div className="watch-actions">
          <button className="btn primary sm" onClick={() => checkAll(false)} disabled={busy}>{busy ? "Checking…" : "Check all for changes"}</button>
          <button className="btn ghost sm" onClick={share}>{copied ? "Link copied" : "Share list"}</button>
          <button className="btn ghost sm" onClick={toggleNotify} aria-pressed={prefs.notify}>{prefs.notify ? "Alerts on" : "Alert me"}</button>
        </div>
      </div>
      <p className="mini-note">Saved in this browser only. With alerts on, Egress re-checks every 30 minutes while it is open and notifies you when a door moves.</p>
      <ul className="watch-list">
        {list.map((w) => {
          const st = status[w.address]; const snap = st?.snap || readSnap(w.address);
          const counts = snap ? Object.values(snap.doors).reduce((c, d) => ({ ...c, [d.verdict]: (c[d.verdict] || 0) + 1 }), {}) : null;
          return (
            <li key={w.address}>
              <button className="watch-open" onClick={() => onOpen(w.address)}><span className="mono">{short(w.address)}</span>
                {counts ? <span className="watch-counts"><i className="c-walk">{counts.walk || 0}</i><i className="c-squeeze">{counts.squeeze || 0}</i><i className="c-stuck">{counts.stuck || 0}</i>{snap && <em>{usd(snap.total)}</em>}</span> : <span className="mini">not checked yet</span>}
              </button>
              <span className="watch-state" aria-live="polite">
                {st?.state === "checking" && "Checking…"}
                {st?.state === "error" && <span className="t-amber">Couldn't check</span>}
                {st?.state === "done" && (st.diff.since == null ? "First check saved" : st.diff.moved.length ? <span className={st.diff.worse ? "t-red" : "t-green"}>{st.diff.moved.length} moved</span> : "No change")}
                {!st && snap && "Last checked " + new Date(snap.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </span>
              <button className="link-x" aria-label={"Remove " + short(w.address)} onClick={() => writeWatch(readWatch().filter((x) => x.address !== w.address))}>×</button>
            </li>
          );
        })}
      </ul>
      </>}
    </details>
  );
}
