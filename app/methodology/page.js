import { ProsePage } from "../../components/SiteChrome";
export const metadata = { title: "Method and FAQ", description: "How Egress decides whether you can sell a Solana token: price-impact model, thresholds, lock checks, data sources and limits.", alternates: { canonical: "/methodology" } };

const FAQ = [
  [
    "What does each door mean?",
    "Open (easy to sell): selling the whole position costs under 2% (the execution shortfall when Jupiter quotes it, else the estimated pool impact) and nothing locks the door. Narrow (sell in pieces): that cost is 2 to 10%, or there is a warning such as mint authority, concentrated holders or a very new pool. Jammed (can't sell): over 10%, under $1,000 of liquidity, an impostor ticker, a honeypot flag, or an issuer that can freeze an unlisted token."
  ],
  [
    "How is estimated pool impact worked out?",
    "Used only when there is no live Jupiter quote. Selling value V into a pool side of T, where T is half the token's total liquidity in USD across pools, costs about V ÷ (T + V). This is the constant-product approximation. Real trades routed through aggregators or stable-swap pools can do better, so treat it as a cautious estimate."
  ],
  [
    "Why is a stablecoin sometimes 'narrow'?",
    "Very large stablecoin positions can exceed what the formula considers deep. Stable-swap pools move much less than the formula assumes, so for big stablecoin bags the estimate is pessimistic."
  ],
  [
    "Why does real USDC have a freeze flag but still show as open?",
    "Regulated stablecoins keep a freeze authority by design. For established assets (at least $5M liquidity and verified or listed on CoinGecko) Egress shows it as information, not a blocker."
  ],
  [
    "What is an impostor ticker?",
    "A token using the symbol of a well-known asset (USDC, USDT, SOL, JUP, BONK) at a different mint address. These are a common trap."
  ],
  [
    "Does Egress need my wallet or signature?",
    "No. Paste any public address, or connect a wallet so Egress can read your public key. It never asks you to sign."
  ],
  [
    "How does the watchlist work?",
    "Press Watch on any wallet. Egress saves it and a compact record of each check in your browser. Next time, it shows which doors moved since your last check. You can share the list as a link and turn on alerts, which notify you while Egress is open in a tab or installed app."
  ],
  [
    "Is there an app?",
    "Egress installs on phones and desktops as a web app: use Add to Home Screen (iOS Safari) or Install (Chrome, Edge, Android)."
  ]
];

export default function Methodology() {
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  return (
    <ProsePage title="Method and FAQ" lede="Every verdict comes from public data and a small set of rules you can read here and in the source.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <h2 id="measures">Three measurements, kept apart</h2>
      <table className="t">
        <thead><tr><th>Name</th><th>What it is</th><th>Used for</th></tr></thead>
        <tbody>
          <tr><td><b>Execution shortfall</b></td><td>Reference value minus a live Jupiter quote's USDC proceeds, in $ and %. The reference is <b>CoinGecko price × balance</b> (the value a wallet app shows), or CoinGecko price × amount in the sell simulator.</td><td><b>Drives the verdict whenever a live quote exists</b>, and is the quoted part of the Exit Gap. It is what the sale actually pays against what the wallet shows, which is the question Egress answers.</td></tr>
          <tr><td><b>Jupiter price impact</b></td><td>The <code>priceImpactPct</code> field exactly as Jupiter reports it for that swap (Jupiter gives a fraction; 1 means 100%, and Jupiter caps it there).</td><td>Shown next to the execution shortfall for comparison. <b>Never used for a verdict or a total</b>: Jupiter measures it against its own reference price, which can differ from CoinGecko's and leaves out the gap between the two prices.</td></tr>
          <tr><td><b>Estimated pool impact</b></td><td>The constant-product model V ÷ (T + V), with T = half the token's total pool liquidity.</td><td><b>Drives the verdict only when no live quote exists</b>, and is the estimated part of the Exit Gap. Red flags (no route, impostor, honeypot, freeze on an unlisted token, under $1,000 liquidity) override both.</td></tr>
        </tbody>
      </table>
      <h2 id="history">Exit health history</h2>
      <p><b>Recorded by Egress.</b> Egress's server checks each watched token about once a day (Vercel Cron, four daily jobs, give or take an hour on the free plan). It is not real-time. Each check stores the token's price, pool liquidity, 24 h volume, the verdict for a $1,000 sale, and the cost of selling $100, $1k and $10k, each under its own name: execution shortfall when Jupiter quoted it (with Jupiter price impact kept beside it for comparison), estimated pool impact when it didn't, or no route.</p>
      <p><b>Easier or harder.</b> The trend compares the latest check with the earliest check that used the same measurement at the same size. An execution shortfall is never compared with an estimated pool impact, and Jupiter price impact never drives the trend. A move under 0.25 points counts as steady. Losing a Jupiter route counts as harder; finding one as easier.</p>
      <p><b>Backfill.</b> Past daily volume and price for the main pool come from CoinGecko onchain OHLCV and are labelled backfill. They show trading activity, not exit cost, and are never drawn as Egress snapshots.</p>
      <p><b>Watching.</b> Anyone can watch a token without an account. The list lives in your browser; the shared daily list stores only the token address (up to 150 tokens). Alerts show in the app when you come back: no emails or push messages.</p>
      <h2 id="exit-gap">Exit Gap and recoverable value</h2>
      <p>Exit Gap = the value wallets show (CoinGecko price × balance) − the estimated recoverable value. One rule decides what each token adds to the recoverable total, everywhere in Egress:</p>
      <ol>
        <li><b>Live quote:</b> what Jupiter says selling the whole balance pays in USDC, capped at the shown value. A Jammed door with a quote still counts what that sale pays, and its card says so.</li>
        <li><b>Estimate:</b> with no quote, Open and Narrow doors count the pool-size estimate. A Jammed door with no quote counts $0.</li>
        <li><b>No way out ($0):</b> no sell route, an impostor ticker, a honeypot flag, or a freeze authority on an unlisted token.</li>
        <li><b>Can't verify ($0, shown apart):</b> no liquidity figure and no quote. Missing data is never treated as safe.</li>
      </ol>
      <p>The gap splits exactly into execution shortfall (quoted holdings), estimated pool impact (holdings without a quote), no way out, and can't verify. Exit efficiency = recoverable ÷ shown. Labels: <b>Live quote</b> (under 2 minutes old), <b>Cached quote</b> (older, with its age), <b>Estimate</b> (pool-size maths), <b>Unavailable</b>, <b>Recorded sample</b>. Confidence is High when live quotes back at least 80% of the shown value and under 5% can't be verified, Medium at 50% or more, and Low otherwise. When CoinGecko gives a token no price, Egress uses the price in its deepest pool, says so, and lowers the confidence. Every check lists what it covered: the 10 largest tokens get quotes, the 12 largest (8 on the free plan) get safety checks, tokens under $1 are skipped, and at most 100 holdings are read per wallet.</p>
      <h2>Data sources</h2>
      <ul>
        <li><b>Holdings:</b> CoinGecko's onchain wallet balances for Solana (USD value and each token's total liquidity).</li>
        <li><b>Locks:</b> GeckoTerminal token info (freeze and mint authority, honeypot flag, holder distribution, verification) for the largest tokens in the wallet.</li>
        <li><b>Pools:</b> top pools per token, with DEX, liquidity and age.</li>
        <li><b>Recent sells:</b> up to 300 recent trades when you open a door.</li>
      </ul>
      <h2>Thresholds</h2>
      <table className="t">
        <thead><tr><th>Verdict</th><th>Rule</th></tr></thead>
        <tbody>
          <tr><td className="t-walk">Open · easy to sell</td><td>Under 2% for the whole position: execution shortfall when Jupiter quoted it (the 10 largest holdings), else estimated pool impact. No red or amber flags</td></tr>
          <tr><td className="t-squeeze">Narrow · sell in pieces</td><td>Crowd check "Almost no trading" or "Few traders" on a token that isn't deep and listed; or a 2 to 10% execution shortfall (or estimated pool impact without a quote), or any warning (mint authority, top-10 holders at or above 50%, oldest pool under 7 days, freeze authority on a listed token)</td></tr>
          <tr><td className="t-stuck">Jammed · can't sell</td><td>Over 10% execution shortfall (or estimated pool impact without a quote), under $1,000 liquidity, impostor ticker, honeypot, freeze authority on an unlisted token, or Jupiter finds no route to USDC</td></tr>
          <tr><td>Unknown</td><td>No liquidity figure from CoinGecko and no live quote. Missing data is never shown as Open</td></tr>
        </tbody>
      </table>
      <h2 id="limited-mode">Free plan mode</h2>
      <p>From 23 Dec 2026 Egress runs on CoinGecko's free Demo plan (about 10,000 calls a month, 100 a minute); until then it uses the Analyst plan, which checks 12 tokens. In free plan mode: Holdings are read from a public Solana RPC node and priced through CoinGecko's onchain price endpoint. Freeze, mint, holder and Crowd checks cover the 8 largest tokens plus SOL, and wallets with very many token accounts are priced partially (common tokens first). Results are cached for several minutes to save calls. If the free plan is rate limited or out of calls, Egress switches to the Analyst plan (12 tokens checked, until that key ends on 31 Dec 2026). Anything it could not check says Unknown or Estimate only; it is never shown as Walk out.</p>
      <h2>FAQ</h2>
      <dl className="faq">{FAQ.map(([q, a]) => (<div key={q}><dt>{q}</dt><dd>{a}</dd></div>))}</dl>
    </ProsePage>
  );
}
