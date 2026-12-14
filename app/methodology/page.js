import { ProsePage } from "../../components/SiteChrome";
import { THRESHOLDS } from "../../lib/egress";
export const metadata = { title: "Method and FAQ", description: "How Egress decides whether you can sell a Solana token: where every number comes from, the rules, the evidence, how stale data is caught, and what it can't tell.", alternates: { canonical: "/methodology" } };

const FAQ = [
  [
    "What does each door mean?",
    "Open (easy to sell): selling the whole position costs under 2% (the less than screen price when Jupiter quotes it, else the estimated pool impact) and nothing locks the door. Narrow (sell in pieces): that cost is 2 to 10%, or there is a warning such as mint authority, concentrated holders or a very new pool. Jammed (hard to sell): over 10%, under $1,000 of liquidity, an impostor ticker, a honeypot flag, or an issuer that can freeze an unlisted token."
  ],
  [
    "How is estimated pool impact worked out?",
    "Used only when there is no live Jupiter quote. Selling value V into a pool side of T costs about V ÷ (T + V), where T is CoinGecko's token liquidity total in USD (the token's own side of its pools; it is not halved, because that figure already counts only the token's side). This is the constant-product approximation. Real trades routed through aggregators or stable-swap pools can do better, so treat it as a cautious estimate."
  ],
  [
    "Why is a stablecoin sometimes 'narrow'?",
    "Very large stablecoin positions can exceed what the formula considers deep. Stable-swap pools move much less than the formula assumes, so for big stablecoin bags the estimate is pessimistic."
  ],
  [
    "Why does real USDC have a freeze flag but still show as open?",
    "Regulated stablecoins keep a freeze authority by design. For established assets (at least $5M liquidity and verified or listed on CoinGecko) Egress shows it as information, not a blocker. The evidence list still shows it."
  ],
  [
    "Why isn't JUP (or another big token) flagged for holder concentration?",
    "For deep, widely traded tokens (listed or verified, at least $1M in pools, at least $1M traded a day, 30+ days of trading) the top 10 wallets are usually exchanges, treasuries and pools, and a few market makers do most on-chain trades. Egress shows both as context in the evidence list. Over 90% in the top 10 still warns, and so do mint and freeze authority."
  ],
  [
    "Is a token with thin liquidity a scam?",
    "Not necessarily. Under $1,000 in pools jams the door because there is almost nothing to sell into. That is a fact about selling, not about intent. Egress only calls out what the data shows: impostor tickers, honeypot flags and authorities."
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

const SOURCES = [
  ["Token balances in a wallet", "CoinGecko onchain wallet balances (Analyst plan) or a public Solana RPC node (free plan)", "Per check; cached 1 min (Analyst) or 5 min (free plan)"],
  ["Token price (the reference price)", "CoinGecko onchain token price; if CoinGecko has none, the price in its deepest pool (labelled)", "Cached 1 min (Analyst) or 5 min (free plan)"],
  ["Token liquidity, all pools (CoinGecko total)", "CoinGecko onchain token data (total reserve in USD). It feeds every estimate and the evidence list. It is a token-level figure, not the sum of the pool table", "Same as price"],
  ["Pools, DEX, pool age, pool prices, 24 h pool volume, each pool's total", "CoinGecko onchain token pools (top 5 used). The pool table's \"This pool's total\" is each pool's own reserve in USD, a separate measurement from the token total, so the two don't match", "Cached 1 min (Analyst) or 30 min (free plan)"],
  ["Freeze and mint authority, honeypot flag, holder distribution, verification", "CoinGecko onchain token info (GeckoTerminal)", "Cached 1 min (Analyst) or 30 min (free plan); holders show CoinGecko's own update date"],
  ["Freeze and mint authority when CoinGecko returns null", "Solana on-chain: the token's mint account read over Solana JSON-RPC (SPL Token and Token-2022 share the first 82 bytes of the mint layout)", "Read at check time; fills only null fields, never overwrites CoinGecko; a failed read stays missing (never counted as safe)"],
  ["Biggest buy that's still easy to sell", "Live Jupiter sell quotes at the simulator sizes: the largest size where it and every smaller size lose under 2%; falls back to the pool-size estimate (labelled) when quotes are missing", "Same quotes as the sell simulator on the page, so the two agree"],
  ["Crowd: trades, wallets, top-5 share", "CoinGecko onchain trades on the main pool (up to 300, last 24 h)", "Cached 1 min (Analyst) or 10 min (free plan)"],
  ["Sell quote, route, Jupiter price impact", "Jupiter swap quote API (read-only, keyless), token to USDC", "Asked live; sell simulator caches 60 s; labelled Live up to 2 min, then Cached with its age"],
  ["Estimated pool impact, sellable at 2% (labelled \"Estimate from pool size\")", "Egress's constant-product model on CoinGecko liquidity", "As fresh as the liquidity figure"],
  ["Trading activity and backfill", "CoinGecko onchain OHLCV (day) for the main pool", "Daily candles; today's unfinished day is dropped"],
  ["Exit history snapshots", "Egress's daily job (Vercel Cron) storing the checks above in Neon", "About once a day; each shows when it was taken"],
  ["Token decimals (free plan)", "Solana RPC", "Per check"],
  [".sol names", "Solana Name Service via a public API", "Per lookup"],
];

export default function Methodology() {
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  return (
    <ProsePage title="Method and FAQ" lede="Every verdict comes from public data and a small set of rules you can read here and in the source. Each card's evidence list shows the same thing for that token.">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <h2 id="question">The question</h2>
      <p>Wallets show what a token is worth at CoinGecko's price. Egress asks what you'd actually get if you sold it now, and whether anything stops the sale. It is read-only and never asks you to sign.</p>

      <h2 id="sources">Where every number comes from</h2>
      <div className="t-wrap"><table className="t">
        <thead><tr><th scope="col">Number</th><th scope="col">Source</th><th scope="col">Freshness</th></tr></thead>
        <tbody>{SOURCES.map(([n, s, f]) => <tr key={n}><td>{n}</td><td>{s}</td><td>{f}</td></tr>)}</tbody>
      </table></div>

      <h2 id="rules">Verdict rules</h2>
      <div className="t-wrap"><table className="t">
        <thead><tr><th scope="col">Verdict</th><th scope="col">Rule</th></tr></thead>
        <tbody>
          <tr><td className="t-walk">Open · easy to sell</td><td>Selling the whole position costs ≤ {THRESHOLDS.walkMaxSlip * 100}% (less than screen price when Jupiter quoted it, else estimated pool impact), and no red or amber signal.</td></tr>
          <tr><td className="t-squeeze">Narrow · sell in pieces</td><td>That cost is {THRESHOLDS.walkMaxSlip * 100} to {THRESHOLDS.squeezeMaxSlip * 100}%, or any amber signal: mint authority, top-10 holders ≥ {THRESHOLDS.concentrationPct}% (≥ {THRESHOLDS.widelyConcentrationPct}% for deep, widely traded tokens), oldest pool under {THRESHOLDS.youngPoolDays} days, freeze authority on a listed token, a thin crowd, or an uncertain reference price.</td></tr>
          <tr><td className="t-stuck">Jammed · hard to sell</td><td>Cost over {THRESHOLDS.squeezeMaxSlip * 100}%, under ${THRESHOLDS.minLiquidityUsd.toLocaleString("en-US")} in pools, no Jupiter route to USDC, an impostor ticker, a honeypot flag, or freeze authority on an unlisted token.</td></tr>
          <tr><td>Unknown · can't tell</td><td>No liquidity figure from CoinGecko and no live quote. Missing data is never shown as Open.</td></tr>
        </tbody>
      </table></div>
      <p>Order: a red signal decides first; then the cost; then the first amber signal. The evidence list marks the row that decided.</p>

      <h3 id="widely">Deep, widely traded tokens</h3>
      <p>A token counts as deep and widely traded when it is listed on CoinGecko or verified on GeckoTerminal, isn't an impostor, has at least ${(THRESHOLDS.widelyReserveUsd / 1e6).toFixed(0)}M in its pools, at least ${(THRESHOLDS.widelyVolumeUsd / 1e6).toFixed(0)}M traded in 24 hours across its pools, and has traded for {THRESHOLDS.widelyMinAgeDays}+ days. For these tokens, top-10 holders under {THRESHOLDS.widelyConcentrationPct}% and a "few traders" crowd (where a handful of market makers do most on-chain trades) are shown as context, not warnings. Tokens with at least ${(THRESHOLDS.establishedReserveUsd / 1e6).toFixed(0)}M in pools that are listed or verified also get mint and freeze authority as context (regulated stablecoins keep both). Real risk still shows: 90%+ concentration, "almost no trading", mint authority below $5M, and every red signal stay as they are.</p>

      <h3 id="reference">Reference price</h3>
      <p>Dollar values use CoinGecko's token price. When CoinGecko has none, Egress uses the price in the token's deepest pool and says so. Egress also reads the deepest pool's price and compares: if the two differ by more than {THRESHOLDS.refPriceGap * 100}%, or a live quote pays under half the reference while the pool size says the sale should cost under {THRESHOLDS.squeezeMaxSlip * 100}%, the card says <b>Reference price uncertain</b>. That is an amber signal, so the door can't be Open. Egress then shows no firm dollar shortfall for that token: the card says <b>Uncertain</b> and gives what a live quote actually pays, and the wallet total sets the disputed value aside (see <a href="#exit-gap">price uncertain</a>). A red signal or a sale costing over 10% still decides the colour.</p>

      <h3 id="evidence">Evidence list</h3>
      <p>Every card lists each signal with its value, its threshold, its source (CoinGecko, Jupiter, Egress's model, or the list of real mints) and its result: Blocks, Warns, Context, Pass or Missing, with Solscan links for the token and its pools and for wallets in the crowd. <b>Missing data is never counted as safe</b>: a check that didn't come back shows Missing, makes Safety checks read Incomplete, and, with no liquidity and no quote, makes the door Unknown. <b>Thin liquidity is not called malicious</b>: under $1,000 in pools jams the door because there is nothing to sell into, and the card says that is not, on its own, a sign of fraud.</p>
      <p><b>Check before you buy shows two readings, not one.</b> <i>Price quote</i> says how the round trip was priced: High with live Jupiter quotes against CoinGecko's token price, Medium when only a pool price was available, Low for a pool-size estimate. <i>Safety checks</i> says whether freeze authority, mint authority and the holder split all came back: Complete, Incomplete (with what is missing) or Not checked. CoinGecko returns "unknown" for the honeypot flag on Solana tokens, so that flag shows Missing and is not part of Safety checks. A High price quote never hides incomplete safety checks.</p>
      <p><b>Two liquidity figures.</b> "Token liquidity, all pools (CoinGecko total)" is CoinGecko's token-level figure. It counts only this token's side of its pools, and it feeds every estimate as it is. "This pool's total" in the pool table is one pool's own liquidity, both sides (base plus quote). They measure different things and are not expected to match; a pool's total is about twice its token side. The "biggest buy that's still easy to sell" is labelled "Estimate from pool size" because it comes from the pool-size model, unless a live quote already shows the whole position sells under 2%.</p>

      <h3 id="deciding">Which row decides</h3>
      <p>One row on each card is marked <b>Decides the verdict</b>. The rule picks the most severe signal first, then the most explanatory one: (1) a red flag, in this order: no sell route, impostor ticker, honeypot, freeze authority on an unlisted token, under $1,000 in pools; (2) otherwise the cost of selling, when it is over 2%; (3) otherwise the first amber signal in this order: <b>reference price uncertain</b>, freeze authority, mint authority, young pool, almost no trading, holder concentration, few traders. Reference-price uncertainty comes before concentration because it changes how every dollar figure on the card should be read, while concentration is a risk for later. The same order picks the plain reason at the top of the card, so the two never disagree.</p>

      <h2 id="measures">Three measurements, kept apart</h2>
      <table className="t">
        <thead><tr><th>Name</th><th>What it is</th><th>Used for</th></tr></thead>
        <tbody>
          <tr><td><b>Less than screen price</b></td><td>Reference value minus a live Jupiter quote's USDC proceeds, in $ and %. The reference is <b>CoinGecko price × balance</b> (the value a wallet app shows), or CoinGecko price × amount in the sell simulator.</td><td><b>Drives the verdict whenever a live quote exists</b>, and is the quoted part of the Exit Gap. It is what the sale actually pays against what the wallet shows, which is the question Egress answers.</td></tr>
          <tr><td><b>Jupiter price impact</b></td><td>The <code>priceImpactPct</code> field exactly as Jupiter reports it for that swap (Jupiter gives a fraction; 1 means 100%, and Jupiter caps it there).</td><td>Shown next to the less than screen price for comparison. <b>Never used for a verdict or a total</b>: Jupiter measures it against its own reference price, which can differ from CoinGecko's and leaves out the gap between the two prices.</td></tr>
          <tr><td><b>Estimated pool impact</b></td><td>The constant-product model V ÷ (T + V), with T = CoinGecko's token liquidity total (the token's side only, not halved).</td><td><b>Drives the verdict only when no live quote exists</b>, and is the estimated part of the Exit Gap. Red flags (no route, impostor, honeypot, freeze on an unlisted token, under $1,000 liquidity) override both.</td></tr>
        </tbody>
      </table>
      <h2 id="exit-gap">Exit Gap and recoverable value</h2>
      <p>Exit Gap = the value wallets show (CoinGecko price × balance) − the estimated recoverable value − any price-uncertain amount, so shown = recoverable + Exit Gap + price uncertain, exactly. One rule decides what each token adds to the recoverable total, everywhere in Egress:</p>
      <ol>
        <li><b>Live quote:</b> what Jupiter says selling the whole balance pays in USDC, capped at the shown value. A Jammed door with a quote still counts what that sale pays, and its card says so.</li>
        <li><b>Estimate:</b> with no quote, Open and Narrow doors count the pool-size estimate. A Jammed door with no quote counts $0.</li>
        <li><b>No way out ($0):</b> no sell route, an impostor ticker, a honeypot flag, or a freeze authority on an unlisted token.</li>
        <li><b>Can't verify ($0, shown apart):</b> no liquidity figure and no quote. Missing data is never treated as safe.</li>
        <li><b>Price uncertain (set aside):</b> when the reference price is disputed, a live quote's proceeds still count as recoverable (that is real USDC), and the rest of the shown value is set aside as <b>price uncertain</b>. It is shown as its own amount and kept out of the Exit Gap, because Egress can't honestly say how much of it is a sale cost and how much is a wrong price. With no quote, the whole shown value is set aside.</li>
      </ol>
      <p>The gap splits exactly into less than screen price (quoted holdings), estimated pool impact (holdings without a quote), no way out, and can't verify. Exit efficiency = recoverable ÷ shown. Labels: <b>Live quote</b> (under 2 minutes old), <b>Cached quote</b> (older, with its age), <b>Estimate</b> (pool-size maths), <b>Unavailable</b>, <b>Recorded sample</b>. Confidence is High when live quotes back at least 80% of the shown value and under 5% can't be verified, Medium at 50% or more, and Low otherwise. When CoinGecko gives a token no price, Egress uses the price in its deepest pool, says so, and lowers the confidence. Every check lists what it covered: the 10 largest tokens get quotes, the 12 largest (8 on the free plan) get safety checks, tokens under $1 are skipped, and at most 100 holdings are read per wallet.</p>

      <h2 id="stale">How stale data is caught</h2>
      <ul>
        <li><b>Quotes:</b> each Jupiter quote carries the time it was taken. Up to 2 minutes old it is labelled Live; older, Cached with its age.</li>
        <li><b>CoinGecko data:</b> cached per endpoint (see the table above). Every result shows when it was fetched.</li>
        <li><b>Recorded sample:</b> if live data fails for the demo wallet or demo token, Egress shows a recording of real API responses, labelled with its capture date. It is never presented as live.</li>
        <li><b>Holders:</b> CoinGecko's holder distribution carries its own update date, shown on the card.</li>
        <li><b>History:</b> each snapshot shows when it was taken; the watchlist shows "last checked". If the daily job misses a day, the gap shows in the chart.</li>
        <li><b>Plan fallback:</b> if a CoinGecko plan is rate limited or out of calls, Egress switches plans; a check that still can't complete shows Missing or Estimate only.</li>
      </ul>

      <h2 id="history">Exit health history</h2>
      <p><b>Recorded by Egress.</b> Egress's server checks each watched token about once a day (Vercel Cron, four daily jobs, give or take an hour on the free plan). It is not real-time. Each check stores the token's price, pool liquidity, 24 h volume, the verdict for a $1,000 sale, and the cost of selling $100, $1k and $10k, each under its own name: less than screen price when Jupiter quoted it (with Jupiter price impact kept beside it for comparison), estimated pool impact when it didn't, or no route.</p>
      <p><b>Easier or harder.</b> The trend compares the latest check with the earliest check that used the same measurement at the same size. A less-than-screen-price figure is never compared with an estimated pool impact, and Jupiter price impact never drives the trend. A move under 0.25 points counts as steady. Losing a Jupiter route counts as harder; finding one as easier.</p>
      <p><b>Backfill.</b> Past daily volume and price for the main pool come from CoinGecko onchain OHLCV and are labelled backfill. They show trading activity, not exit cost, and are never drawn as Egress snapshots.</p>
      <p><b>Watching.</b> Anyone can watch a token without an account. The list lives in your browser; the shared daily list stores only the token address (up to 150 tokens). Alerts show in the app when you come back: no emails or push messages.</p>

      <h2 id="limits">What Egress can't determine</h2>
      <ul>
        <li>Future liquidity: a pool can be pulled after the check. Locked or burned liquidity isn't verified.</li>
        <li>Who holds the supply: CoinGecko gives the top-10 share, not the wallet addresses, so holders aren't named or linked (crowd wallets are).</li>
        <li>Intent: Egress doesn't judge whether a team is honest. It reports authorities, flags and selling conditions.</li>
        <li>Transfer taxes, transfer hooks and other Token-2022 extensions beyond what Jupiter's quote reflects.</li>
        <li>Off-chain exits: centralised exchange order books aren't included; Egress measures on-chain selling to USDC.</li>
        <li>A guaranteed price: a quote is a snapshot; the real fill depends on timing and slippage settings.</li>
        <li>Tokens outside the checked set: quotes cover the 10 largest holdings, safety checks the 12 largest (8 on the free plan), tokens under $1 are skipped, and at most 100 holdings are read per wallet. Each check lists what it covered.</li>
      </ul>

      <h2 id="limited-mode">Free plan mode</h2>
      <p>From 23 Dec 2026 Egress runs on CoinGecko's free Demo plan (about 10,000 calls a month, 100 a minute); until then it uses the Analyst plan, which checks 12 tokens. In free plan mode: Holdings are read from a public Solana RPC node and priced through CoinGecko's onchain price endpoint. Freeze, mint, holder and Crowd checks cover the 8 largest tokens plus SOL, and wallets with very many token accounts are priced partially (common tokens first). Results are cached for several minutes to save calls. If the free plan is rate limited or out of calls, Egress switches to the Analyst plan (12 tokens checked, until that key ends on 31 Dec 2026). Anything it could not check says Unknown or Estimate only; it is never shown as Walk out.</p>
      <h2>FAQ</h2>
      <dl className="faq">{FAQ.map(([q, a]) => (<div key={q}><dt>{q}</dt><dd>{a}</dd></div>))}</dl>
    </ProsePage>
  );
}
