import { ProsePage } from "../../components/SiteChrome";
export const metadata = { title: "About", description: "Egress is a free, read-only exit check for Solana wallets: it shows which tokens you could actually sell today, and why not.", alternates: { canonical: "/about" } };

export default function About() {
  return (
    <ProsePage title="About Egress" lede="Wallets tell you what a token is worth. Egress tells you whether you could actually leave.">
      <h2>Why it exists</h2>
      <p>On Solana, a token can show a healthy dollar value while the pool behind it is too thin to sell into, the issuer can freeze it, or the ticker is a copy of a famous one. People find out when they try to sell. Egress checks before that moment.</p>
      <h2>What it does</h2>
      <ul>
        <li>Turns every token in a wallet into a door: <b className="t-walk">open</b>, <b className="t-squeeze">narrow</b> or <b className="t-stuck">jammed</b>, with the reason in plain words.</li>
        <li>Shows the evidence: the execution shortfall of a live quote (with Jupiter price impact beside it) or, without a quote, the estimated pool impact, how much you could sell at up to 2%, who holds the supply, recent sell sizes and the pools behind it.</li>
        <li>Remembers wallets you watch in your browser and shows which doors moved since your last check.</li>
        <li>Watches tokens without an account: Egress's server checks each watched token about once a day and charts whether the exit is getting easier or harder.</li>
      </ul>
      <h2>What it is not</h2>
      <p>Egress is read-only. It never asks you to sign anything, never holds funds, and is not financial advice. The numbers are estimates from public market data. See the <a href="/methodology">method</a>.</p>
      <h2>Who made it</h2>
      <p>Egress is built by Demir. It started as an entry to Long Tail, the CoinGecko API and Superteam hackathon on Solana, and is open source under the MIT licence on <a href="https://github.com/demir-sama/egress">GitHub</a>.</p>
      <p className="mini-note">Data provided by CoinGecko. On-chain data provided by GeckoTerminal. Data by CoinGecko API.</p>
    </ProsePage>
  );
}
