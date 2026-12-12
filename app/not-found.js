import { SiteHeader, SiteFooter } from "../components/SiteChrome";
export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main>
      <SiteHeader />
      <section className="errpage">
        <svg viewBox="0 0 240 120" aria-hidden="true" className="errdoor"><path d="M10 100H230M10 100V20H230V100" className="wall" /><path d="M100 100V60h40v40" className="arc" /></svg>
        <p className="eyebrow">404</p>
        <h1>No door here.</h1>
        <p className="lede">This page doesn't exist. The exits are this way.</p>
        <p><a className="btn primary" href="/">Check a wallet</a> <a className="btn ghost" href="/?demo=1">Open the demo</a></p>
      </section>
      <SiteFooter />
    </main>
  );
}
