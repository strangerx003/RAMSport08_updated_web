"use client";

import Link from "next/link";
import BrandLogo from "@/components/brand/BrandLogo";
import { FormEvent, useState } from "react";
import { notifyError } from "@/lib/notify";

const audiences = [
  ["Independent consultants", "Move from brief to evidence faster", "Build a credible model, explain the result and prepare a client-ready export without maintaining a maze of private spreadsheets."],
  ["Engineering teams", "Work from the same RAM baseline", "Keep component assumptions, diagrams and results in one repeatable workflow that another engineer can review."],
  ["Companies", "Make analysis easier to govern", "Give programmes a consistent modelling approach and a clearer record for design reviews, tenders and assurance."],
] as const;

const benefits = [
  ["See the architecture", "Express series, parallel, voting and fault logic visually, so discussions begin with the system rather than a hidden formula."],
  ["Find what drives risk", "Use success-path and failure-path views to focus attention on the components and combinations that matter."],
  ["Challenge assumptions", "Keep failure and repair inputs visible and reusable instead of burying them in disconnected workbooks."],
  ["Explain the number", "Put system results beside calculation logic so reviewers can follow how the answer was produced."],
  ["Compare design choices", "Restructure a model and recalculate to explore redundancy, maintainability and architecture trade-offs."],
  ["Carry evidence forward", "Export diagrams, tables and method notes into familiar formats for handover and review."],
] as const;

const modules = [
  ["01", "Data Register", "", "Maintain the shared component baseline used across RAMS analyses and project files."],
  ["02", "RBD", "", "Model success paths, redundancy and grouped subsystems. Calculate failure rate, MTBF, MTTR and availability."],
  ["03", "FTA", "", "Build failure logic, evaluate the top event and keep the calculation explanation close."],
  ["04", "Weibull Analysis", "", "Fit life-data models, review confidence bounds and understand failure behaviour over time."],
  ["05", "MIL-STD-217F", "", "Estimate electronic-part reliability using parts-count and parts-stress methods."],
  ["06", "FMECA", "", "Structure failure modes, effects, criticality, detection and mitigation actions."],
  ["07", "LCC-PM", "", "Plan preventive maintenance, its resources and the life-cycle cost of the strategy."],
  ["08", "LCC-CM", "", "Cost corrective maintenance, downtime and the repair burden of each asset."],
  ["09", "Spare Parts Analysis", "", "Turn demand, repair and lead-time assumptions into practical stock decisions."],
  ["10", "RCIL", "In development", "Maintain reliability-critical items and connect them to controls, actions and evidence."],
  ["11", "SCIL", "In development", "Maintain safety-critical items and connect them to controls, actions and assurance evidence."],
] as const;

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [contactState, setContactState] = useState<"idle" | "sending" | "sent">("idle");
  const [contactMessage, setContactMessage] = useState("");
  async function submitEnquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setContactState("sending"); setContactMessage("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(form.entries())) }).catch(() => null);
    const result = response ? await response.json().catch(() => ({})) as { error?: string } : {};
    if (!response?.ok) { setContactState("idle"); notifyError(result.error || "Your enquiry could not be sent. Please try again."); return; }
    event.currentTarget.reset(); setContactState("sent"); setContactMessage("Thank you. Your enquiry has been received by the RAMSport team.");
  }
  return <div className="nova-page">
    <a className="nova-skip" href="#main">Skip to content</a>
    <header className="nova-nav-shell"><nav className="nova-nav" aria-label="Primary navigation">
      <Link className="nova-brand" href="/"><BrandLogo className="nova-mark"/><span><strong>RAMSport</strong><small>RAMS engineering workspace</small></span></Link>
      <div id="landing-menu" className={`nova-links ${menuOpen ? "open" : ""}`}><a href="#application">Product</a><a href="#benefits">Why RAMSport</a><a href="#modules">Workspace modules</a><a href="#workflow">Working method</a><a href="#storage">Data ownership</a><a href="#contact">Contact</a></div>
      <div className="nova-actions"><Link href="/login">Sign in</Link><Link className="nova-button small" href="/login">Open RAMSport</Link><button className="nova-menu" onClick={() => setMenuOpen(value => !value)} aria-expanded={menuOpen} aria-controls="landing-menu" aria-label="Toggle navigation"><span/><span/></button></div>
    </nav></header>

    <main id="main">
      <section className="nova-hero">
        <div className="nova-hero-copy" id="application"><p className="nova-kicker">RAMS engineering workspace</p><h1 className="nova-tagline">Prove reliability.<br/>Defend availability.<br/><em>Sign off safety.</em></h1><p className="nova-lede">One workspace for reliability, availability, maintainability and safety: shared component data, connected models, and results a reviewer can follow.</p><div className="nova-hero-actions"><Link className="nova-button" href="/login">Open RAMSport</Link><a className="nova-button ghost" href="#contact">Talk to our team</a></div><div className="nova-proof"><span>Browser-based RAMS workspace</span><span>Eight analysis modules available</span><span>Reviewable, explainable outputs</span></div></div>
        <div className="nova-console" aria-label="Current RAMSport workspace preview"><div className="nova-window"><div><i/><i/><i/></div><span>Rail communications project / Reliability model</span><b>Analysis ready</b></div><div className="nova-console-body"><aside><strong>RAMSport</strong><span>Files</span><span>Data Register</span><span className="active">RBD</span><span>FTA</span><span>Weibull Analysis</span><span>MIL-STD-217F</span><span>FMECA</span><span>LCC-PM</span><span>LCC-CM</span><span>Spare Parts</span><span>RCIL — Soon</span><span>SCIL — Soon</span></aside><div className="nova-model"><header><div><strong>Passenger information availability</strong><small>Files / Communications / Passenger Information RBD</small></div><span>Calculate</span></header><div className="nova-workspace-strip"><b>24 components</b><b>3 groups</b><b>1oo2 configuration</b></div><svg viewBox="0 0 650 270" role="img" aria-label="Passenger information reliability block diagram"><path d="M105 135H150M245 135H285M380 78H415M380 192H415M510 78H545V135M510 192H545V135H590M285 135V78H305M285 135V192H305"/><g transform="translate(20 108)"><rect width="85" height="54" rx="7"/><text x="42" y="25">STATION</text><text className="sub" x="42" y="40">MMI</text></g><g transform="translate(150 108)"><rect width="95" height="54" rx="7"/><text x="47" y="25">FOTS</text><text className="sub" x="47" y="40">NETWORK</text></g><g transform="translate(305 51)"><rect width="75" height="54" rx="7"/><text x="37" y="25">SERVER</text><text className="sub" x="37" y="40">A</text></g><g transform="translate(305 165)"><rect width="75" height="54" rx="7"/><text x="37" y="25">SERVER</text><text className="sub" x="37" y="40">B</text></g><g transform="translate(415 51)"><rect width="95" height="54" rx="7"/><text x="47" y="25">DISPLAY</text><text className="sub" x="47" y="40">CONTROL</text></g><g transform="translate(415 165)"><rect width="95" height="54" rx="7"/><text x="47" y="25">PA</text><text className="sub" x="47" y="40">CONTROL</text></g><g transform="translate(590 108)"><rect width="55" height="54" rx="7"/><text x="27" y="33">OUT</text></g></svg><div className="nova-results"><div><small>λ (1/h)</small><strong>2.43 × 10⁻⁶</strong></div><div><small>MTBF</small><strong>411,523 h</strong></div><div><small>Availability</small><strong>99.9971%</strong></div></div><div className="nova-model-notes"><span><b>Architecture checked</b><small>Connected success path with 1oo2 server redundancy</small></span><span><b>Evidence ready</b><small>Model, calculation and explanation export together</small></span></div></div></div></div>
      </section>
      <div className="nova-marquee">MODEL SUCCESS PATHS • TRACE FAILURE LOGIC • QUANTIFY AVAILABILITY • EXPLAIN THE RESULT • EXPORT THE EVIDENCE</div>

      <section className="nova-section" id="benefits"><p className="nova-label">01 / Who it helps</p><div className="nova-heading"><p>One application.<br/>Different scales of work.</p><h2>From an independent study to a company-wide engineering method.</h2></div><div className="nova-audiences">{audiences.map(([label,title,copy],i)=><article key={label}><span>0{i+1}</span><small>{label}</small><h3>{title}</h3><p>{copy}</p></article>)}</div></section>

      <section className="nova-section nova-benefits"><p className="nova-label">02 / Why RAMSport</p><div className="nova-heading"><p>Useful before,<br/>during and after review.</p><h2>A clearer route from “how is it built?” to “is it good enough?”</h2></div><div className="nova-benefit-grid">{benefits.map(([title,copy],i)=><article key={title}><span>{String(i+1).padStart(2,"0")}</span><h3>{title}</h3><p>{copy}</p></article>)}</div></section>

      <section className="nova-modules" id="modules"><div className="nova-modules-intro"><p className="nova-label">03 / Workspace modules</p><h2>A connected RAMS workspace, <em>built around real project work.</em></h2><p>Core analyses share one component baseline, project files and review workflow. RCIL and SCIL are being developed as separate specialist modules.</p><div className="nova-module-summary"><article><strong>9</strong><span>connected analysis and data tools</span></article><article><strong>2</strong><span>specialist modules in development</span></article><article><strong>1</strong><span>shared project baseline</span></article></div></div><div className="nova-module-list">{modules.map(([code,name,state,copy])=><article className={state ? "planned" : "live"} key={name}><span>{code}</span><h3>{name}</h3><p>{copy}</p>{state && <b>{state}</b>}</article>)}</div></section>

      <section className="nova-section" id="workflow"><p className="nova-label">04 / Working method</p><div className="nova-heading"><p>Four moves.<br/>One engineering thread.</p><h2>Build the evidence without losing the reasoning.</h2></div><div className="nova-flow">{[["BASELINE","Capture what is known","Record identity, failure rate, repair time and operating assumptions."],["ARCHITECTURE","Draw how the system behaves","Use RBDs for success paths and fault trees for combinations that cause failure."],["CALCULATION","Quantify the design","Calculate when the model is ready, with the reasoning available beside the result."],["DECISION","Review and communicate","Use the visible model and exports to support a design or client conversation."]].map(([tag,title,copy],i)=><article key={tag}><b>0{i+1}</b><div><small>{tag}</small><h3>{title}</h3><p>{copy}</p></div></article>)}</div></section>

      <section className="nova-storage" id="storage"><div><p className="nova-label">05 / User-owned data</p><h2>Your files.<br/>Your cloud.<br/>Your control.</h2></div><div><p className="nova-storage-lead">RAMSport saves engineering files in the approved user’s own cloud account.</p><ul><li>Google accounts use Google Drive</li><li>Microsoft and Outlook accounts use OneDrive</li><li>RAMSport access remains subscription-controlled</li></ul></div></section>

      <section className="nova-contact" id="contact"><div><p className="nova-kicker" id="standards">Built around recognised RAMS methods</p><h2>Discuss your RAMS work with the RAMSport team.</h2><p>Contact us about application access, subscriptions, demonstrations or project workflows.</p></div><form className="nova-contact-form" onSubmit={submitEnquiry}><label>Name<input name="name" minLength={2} maxLength={80} autoComplete="name" required/></label><label>Organisation <span>(optional)</span><input name="organisation" maxLength={120} autoComplete="organization"/></label><label className="wide">Email<input name="email" type="email" maxLength={254} autoComplete="email" required/></label><label className="wide">Enquiry<textarea name="query" rows={5} minLength={10} maxLength={3000} required/></label><button className="nova-button light" type="submit" disabled={contactState === "sending"}>{contactState === "sending" ? "Sending…" : "Submit enquiry"}</button>{contactMessage && <p className={`wide nova-contact-status ${contactState}`} role="status">{contactMessage}</p>}</form></section>
    </main>
    <footer className="nova-footer"><div className="nova-footer-lead"><div className="nova-brand"><BrandLogo className="nova-mark"/><span><strong>RAMSport</strong><small>The port for RAMS engineering</small></span></div><h2>Connect the analysis.<br/>Keep the evidence.</h2><Link className="nova-button" href="/login">Open RAMSport</Link></div><div className="nova-footer-links"><div><strong>Workspace</strong><a href="#benefits">Why RAMSport</a><a href="#modules">Workspace modules</a><a href="#workflow">Working method</a></div><div><strong>Access</strong><Link href="/login">Sign in</Link><a href="#storage">Data ownership</a><a href="#contact">Contact</a></div><div><strong>Methods</strong><span>IEC 61078 RBD</span><span>IEC 61025 FTA</span><span>RAMS engineering</span></div></div><div className="nova-footer-bottom"><span>© 2026 RAMSport</span><p>Prove reliability. Defend availability. Sign off safety.</p><a href="#main">Back to top</a></div></footer>
  </div>;
}
