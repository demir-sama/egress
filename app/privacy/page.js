import { ProsePage } from "../../components/SiteChrome";
export const metadata = { title: "Privacy policy", description: "What Egress collects (very little), what stays in your browser, and which services process requests.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <ProsePage title="Privacy policy" lede="Last updated 13 December 2026. Short version: no accounts, no tracking cookies, and your watchlist never leaves your browser.">
      <h2>What we process</h2>
      <ul>
        <li><b>Wallet addresses you check.</b> Public Solana addresses are sent to our server and on to CoinGecko (and, in free plan mode, a public Solana RPC node) to fetch balances and market data. We do not store them in a database. Server logs keep a shortened form (first and last four characters) for up to the log retention of our host.</li>
        <li><b>Connecting a wallet.</b> Egress only reads your public key from Phantom, Solflare or Backpack. It never requests a signature or a transaction.</li>
        <li><b>Your watchlist and past checks.</b> Stored in your browser's local storage on your device. Clearing site data deletes them. We cannot see them.</li>
        <li><b>Usage metrics.</b> We use Vercel Speed Insights and, when enabled, Vercel Web Analytics. Both are cookie-free and report aggregate page views and performance, not who you are.</li>
        <li><b>Notifications.</b> If you turn on alerts, your browser shows them locally. We do not run a push server and store no subscription.</li>
      </ul>
      <h2>Who processes requests</h2>
      <p>Vercel (hosting and logs), CoinGecko (market and on-chain data), and a public Solana RPC provider in free plan mode. Each receives only what is needed to answer the request.</p>
      <h2>Your choices</h2>
      <p>You can use Egress without connecting a wallet. You can remove watched wallets at any time, or clear site data in your browser to delete everything Egress stored on your device.</p>
      <h2>Contact</h2>
      <p>Open an issue on <a href="https://github.com/demir-sama/egress/issues">GitHub</a>.</p>
    </ProsePage>
  );
}
