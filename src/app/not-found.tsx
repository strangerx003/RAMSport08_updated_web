import Link from "next/link";

export default function NotFound() {
  return <main className="unauthorized-page"><section className="unauthorized-card" style={{ maxWidth: 640 }}>
    <p className="eyebrow">404 · PAGE NOT FOUND</p><h1>That page is not available.</h1>
    <p>The address may be outdated, or the page may have moved. Return to RAMSport and continue from the workspace.</p>
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}><Link className="primary-button" href="/">Go to RAMSport</Link><Link className="secondary-button" href="/login">Sign in</Link></div>
  </section></main>;
}
