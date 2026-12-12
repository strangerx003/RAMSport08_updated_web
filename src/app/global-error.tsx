"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body><main className="unauthorized-page"><section className="unauthorized-card" style={{ maxWidth: 640 }}>
    <p className="eyebrow">TEMPORARY ERROR</p><h1>RAMSport needs a moment.</h1>
    <p>We could not load this page. Try again, and contact the administrator if the problem continues.</p>
    <button className="primary-button" onClick={() => reset()}>Try again</button>
  </section></main></body></html>;
}
