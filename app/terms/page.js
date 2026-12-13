import { ProsePage } from "../../components/SiteChrome";
export const metadata = { title: "Terms of use", description: "Egress is a free, read-only information tool. Not financial advice. Estimates only.", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <ProsePage title="Terms of use" lede="Last updated 13 December 2026.">
      <h2>1. Information only, not financial advice</h2>
      <p>Egress shows estimates derived from public market and on-chain data. Nothing on this site is financial, investment, legal or tax advice, or a recommendation to buy, sell or hold any asset. Decide for yourself and, where needed, ask a qualified adviser.</p>
      <h2>2. Read-only</h2>
      <p>Egress never asks you to sign a transaction, never moves funds and never has custody of anything. If anything claiming to be Egress asks you to sign or share a seed phrase, it is not us.</p>
      <h2>3. Estimates can be wrong</h2>
      <p>Price impact is modelled from total pool liquidity and can differ from what a real trade gets, especially for stablecoins, routed trades and fast-moving markets. Data can be delayed, incomplete or unavailable. A token marked "walk out" can still fall in price or become illiquid.</p>
      <h2>4. Fair use</h2>
      <p>Do not scrape, overload or try to bypass rate limits. We may limit or block abusive traffic.</p>
      <h2>5. No warranty, limited liability</h2>
      <p>Egress is provided "as is", without warranties of any kind. To the extent the law allows, the authors are not liable for losses arising from use of the site or reliance on its output.</p>
      <h2>6. Open source</h2>
      <p>The code is MIT-licensed. Market data belongs to its providers and is shown with attribution: data provided by CoinGecko, on-chain data provided by GeckoTerminal.</p>
    </ProsePage>
  );
}
