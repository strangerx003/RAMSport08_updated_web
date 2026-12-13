"use client";

import Link from "next/link";
import AppShell from "@/components/layout/AppShell";

export default function LccPage() {
  return <AppShell title="LCC" eyebrow="Life-cycle cost analysis">
    <section className="lcc-module-choice" aria-labelledby="lcc-heading">
      <div><h2 id="lcc-heading">Choose the maintenance analysis</h2><p>Use one LCC module for preventive and corrective maintenance cost analysis.</p></div>
      <div className="lcc-choice-grid">
        <Link href="/lcc-pm"><span>PM</span><strong>Preventive Maintenance</strong><p>Plan scheduled tasks, intervals, labour, materials and whole-life cost.</p><b>Open analysis</b></Link>
        <Link href="/lcc-cm"><span>CM</span><strong>Corrective Maintenance</strong><p>Evaluate failures, repair activity, downtime, resources and whole-life cost.</p><b>Open analysis</b></Link>
      </div>
    </section>
  </AppShell>;
}
