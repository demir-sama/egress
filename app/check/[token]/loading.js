import { SiteHeader } from "../../../components/SiteChrome";

export default function Loading() {
  return (
    <main>
      <SiteHeader />
      <section className="pb-loading" aria-busy="true">
        <p className="pb-kicker" role="status">Checking the way out… asking CoinGecko and Jupiter.</p>
        <div className="card skel-card" aria-hidden="true" />
      </section>
    </main>
  );
}
