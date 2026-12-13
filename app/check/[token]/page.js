import { cache } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { prebuyCheck } from "../../../lib/prebuy-data";
import { prebuyError } from "../../../lib/prebuy-error";
import { parseAmount, cleanQuery, LIGHT, roundTripLine } from "../../../lib/prebuy";
import { checkRate } from "../../../lib/rate-limit";
import { log } from "../../../lib/log";
import { SiteHeader, SiteFooter } from "../../../components/SiteChrome";
import { PreBuyForm, PreBuyResult } from "../../../components/PreBuy";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const run = cache(async (token, amount) => {
  const q = cleanQuery(token);
  const V = parseAmount(amount ?? "500");
  if (!q) return { error: "Type a token name, symbol or address.", q: "", V: V ?? 500 };
  if (V == null) return { error: "Enter an amount between $1 and $10,000,000.", q, V: 500 };
  try { return { r: await prebuyCheck(q, V), q, V }; }
  catch (e) { const { error, status } = prebuyError(e); log("warn", "check_page.failed", { status }); return { error, q, V }; }
});

const params = async (p, s) => [decodeURIComponent((await p).token || ""), (await s)?.amount];

export async function generateMetadata({ params: p, searchParams: s }) {
  const [token, amount] = await params(p, s);
  const { r, V } = await run(token, amount);
  if (!r) return { title: "Check before you buy", robots: { index: false } };
  const title = "Before you buy " + r.symbol + ": " + LIGHT[r.light].label;
  const description = (r.line || "Egress can't tell what you'd get back.") + " Data by CoinGecko API.";
  const image = "/api/card?buy=" + r.mint + "&usd=" + V;
  return {
    title, description,
    alternates: { canonical: "/check/" + (token.toLowerCase() === "demo" ? "demo" : r.mint) + "?amount=" + V },
    openGraph: { title, description, url: "/check/" + r.mint + "?amount=" + V, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function CheckPage({ params: p, searchParams: s }) {
  const [token, amount] = await params(p, s);
  const rate = checkRate({ headers: await headers() });
  const res = rate.ok ? await run(token, amount) : { error: "Too many checks from this connection. Try again in " + rate.retryAfter + " seconds.", q: token, V: 500 };
  const share = res.r ? "/check/" + (token.toLowerCase() === "demo" ? "demo" : res.r.mint) + "?amount=" + res.V : "";
  return (
    <main id="main">
      <SiteHeader />
      <section className="hero pb-hero">
        <div className="hero-copy">
          <p className="own-h">Check before you buy</p>
          <PreBuyForm token={res.r && token.toLowerCase() !== "demo" ? res.r.symbol : res.q} amount={String(res.V)} compact />
        </div>
      </section>
      {res.r ? <PreBuyResult r={res.r} share={share} /> : (
        <section className="status err" role="alert">
          <span>{res.error}</span>
          <Link className="btn ghost sm" href="/check/demo?amount=2000">Try the demo token</Link>
        </section>
      )}
      <p className="fine pb-back"><Link href="/">← Back to Egress</Link> · Read-only: Egress never asks you to sign anything.</p>
      <SiteFooter />
    </main>
  );
}
