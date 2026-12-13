/** Shared header and footer for every page. */
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="top">
      <Link className="exit-sign" href="/" aria-label="Egress home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9 21l2-7 3 2v5M8 12l3-3 3 2 3 1M11 14l-3 3" /></svg>EGRESS</Link>
      <nav aria-label="Main"><Link href="/methodology">Method</Link><Link href="/about">About</Link><a href="https://github.com/demir-sama/egress" target="_blank" rel="noreferrer">Source</a></nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="foot site-foot">
      <div className="foot-cols">
        <div><b>Egress</b><p>Exit checks for Solana wallets. Read-only. Not financial advice.</p></div>
        <nav aria-label="Product"><b>Product</b><Link href="/">Check a wallet</Link><Link href="/?demo=1">Demo wallet</Link><Link href="/methodology">Method and FAQ</Link></nav>
        <nav aria-label="Company"><b>About</b><Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><a href="https://github.com/demir-sama/egress" target="_blank" rel="noreferrer">Source (MIT)</a></nav>
      </div>
      <div className="foot-base foot-credit"><span>Built by Demir</span></div>
      <p className="foot-data" aria-label="Data credits"><a href="https://www.coingecko.com/en/api?utm_source=egress&utm_medium=referral" target="_blank" rel="noreferrer">Data by CoinGecko API</a> · <a href="https://www.geckoterminal.com/?utm_source=egress&utm_medium=referral" target="_blank" rel="noreferrer">On-chain data provided by GeckoTerminal</a> · Sell quotes by <a href="https://jup.ag" target="_blank" rel="noreferrer">Jupiter</a></p>
    </footer>
  );
}

/** @param {{ title: string, lede?: string, children: React.ReactNode }} props */
export function ProsePage({ title, lede, children }) {
  return (
    <main>
      <SiteHeader />
      <article className="prose">
        {title && <h1>{title}</h1>}
        {lede && <p className="lede">{lede}</p>}
        {children}
      </article>
      <SiteFooter />
    </main>
  );
}
