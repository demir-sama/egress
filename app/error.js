"use client";
import { useEffect } from "react";
export default function Error({ error, reset }) {
  useEffect(() => { console.warn("egress.ui_error", error?.digest || ""); }, [error]);
  return (
    <main>
      <section className="errpage" role="alert">
        <p className="eyebrow">Something broke</p>
        <h1>That door jammed.</h1>
        <p className="lede">An unexpected error stopped this page. Your watchlist is safe in your browser.</p>
        <p><button className="btn primary" onClick={() => reset()}>Try again</button> <a className="btn ghost" href="/?demo=1">Open the demo</a></p>
      </section>
    </main>
  );
}
