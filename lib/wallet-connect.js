/**
 * Read-only wallet connect helpers. Pure functions over a window-like object so they can be unit-tested.
 * Egress only asks the wallet for its PUBLIC ADDRESS. It never builds, requests or signs a message or a transaction.
 */

/** Install pages shown on desktop when no wallet is found. */
export const INSTALL_LINKS = [
  { name: "Phantom", href: "https://phantom.app/download" },
  { name: "Solflare", href: "https://solflare.com/download" },
  { name: "Backpack", href: "https://backpack.app/downloads" },
];

const usable = (p) => !!p && typeof p.connect === "function";

/** Display name for a provider, from the slot it came from and its own flags. */
function nameOf(p, slot) {
  if (slot !== "solana") return slot;
  if (p.isPhantom) return "Phantom";
  if (p.isSolflare) return "Solflare";
  if (p.isBackpack) return "Backpack";
  return "your wallet";
}

/**
 * Pick the wallet provider to use, in this order: Phantom, Solflare, Backpack, then the generic window.solana.
 * @param {any} win a window-like object
 * @returns {{ name: string, provider: any } | null}
 */
export function pickProvider(win) {
  const candidates = [
    ["Phantom", win?.phantom?.solana],
    ["Solflare", win?.solflare],
    ["Backpack", win?.backpack?.solana ?? win?.backpack],
    ["solana", win?.solana],
  ];
  for (const [slot, p] of candidates) if (usable(p)) return { name: nameOf(p, slot), provider: p };
  return null;
}

/** The public key as a string, from the connect result or from the provider itself (some wallets only set it there). */
export function readPublicKey(res, provider) {
  const pk = res?.publicKey ?? provider?.publicKey ?? (typeof res === "string" ? res : null);
  const s = pk == null ? "" : String(typeof pk.toBase58 === "function" ? pk.toBase58() : pk);
  return s && s !== "[object Object]" ? s : "";
}

/**
 * Turn whatever a wallet threw into what actually happened.
 * @returns {{ kind: "rejected" | "failed", text: string }}
 */
export function mapConnectError(err, name) {
  const code = err?.code ?? err?.error?.code;
  const msg = String(err?.message ?? err?.error?.message ?? err ?? "");
  if (code === 4001 || code === "ACTION_REJECTED" || /user rejected|rejected the request|request rejected|user denied|user cancel/i.test(msg)) {
    return { kind: "rejected", text: "Connection cancelled" };
  }
  return { kind: "failed", text: "Couldn't connect to " + (name || "your wallet") + ", try again or paste your address" };
}

/** True for phones and tablets, where wallet apps open sites in their own in-app browser. */
export function isMobileUA(ua) {
  return /android|iphone|ipad|ipod|mobile/i.test(String(ua || ""));
}

/** Deep links that open this page inside the wallet app's in-app browser, where connecting works. */
export function deepLinks(url, origin) {
  const u = encodeURIComponent(url), ref = encodeURIComponent(origin);
  return [
    { name: "Phantom", href: "https://phantom.app/ul/browse/" + u + "?ref=" + ref },
    { name: "Solflare", href: "https://solflare.com/ul/v1/browse/" + u + "?ref=" + ref },
  ];
}

/**
 * Connect read-only. Resolves to one of:
 *  { ok: true, address, name }
 *  { ok: false, kind: "none" }                 no wallet in this browser (the page then shows install links or deep links)
 *  { ok: false, kind: "rejected" | "failed", text, name }
 * Calls only provider.connect(); an already-connected wallet is reused without asking again.
 */
export async function connectWallet(win, log = (...a) => console.error(...a)) {
  const found = pickProvider(win);
  if (!found) return { ok: false, kind: "none" };
  const { name, provider } = found;
  try {
    let address = provider.isConnected ? readPublicKey(null, provider) : "";
    if (!address) address = readPublicKey(await provider.connect(), provider);
    if (!address) throw new Error("The wallet did not share a public address");
    return { ok: true, address, name };
  } catch (err) {
    const m = mapConnectError(err, name);
    if (m.kind === "failed") log("Egress wallet connect failed (" + name + "):", err);
    return { ok: false, kind: m.kind, text: m.text, name };
  }
}
