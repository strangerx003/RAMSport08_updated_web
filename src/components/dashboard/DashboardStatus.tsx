"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAccountSession } from "@/services/auth/session";

type StatusItem = { label: string; detail: string; level: "critical" | "normal" };

export default function DashboardStatus() {
  const [items, setItems] = useState<StatusItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void (async () => {
      const session = await getAccountSession();
      const next: StatusItem[] = [];
      try {
        const health = await fetch("/api/health", { cache: "no-store" });
        next.push(health.ok ? { label: "Application", detail: "Operational", level: "normal" } : { label: "Application", detail: "Health check failed", level: "critical" });
      } catch { next.push({ label: "Application", detail: "Health check unavailable", level: "critical" }); }
      try {
        const cloud = await fetch("/api/cloud/status", { cache: "no-store" });
        if (cloud.ok) {
          const body = await cloud.json() as { connection?: { label?: string } | null };
          next.push(body.connection ? { label: "Cloud storage", detail: body.connection.label || "Connected", level: "normal" } : { label: "Cloud storage", detail: "Not connected", level: session?.role === "admin" ? "normal" : "critical" });
        }
      } catch { next.push({ label: "Cloud storage", detail: "Status unavailable", level: "critical" }); }
      if (session?.role === "admin") {
        try {
          const tracker = await fetch("/api/admin/tracker", { cache: "no-store" });
          if (tracker.ok) {
            const body = await tracker.json() as { summary?: { activeLast24Hours?: number }; subscription?: { status?: string } };
            next.push({ label: "Monitoring", detail: `${body.summary?.activeLast24Hours ?? 0} active user(s) in 24h`, level: "normal" });
            next.push({ label: "Subscription", detail: body.subscription?.status === "review-required" ? "Review required" : "Current", level: body.subscription?.status === "review-required" ? "critical" : "normal" });
          }
        } catch { next.push({ label: "Monitoring", detail: "Tracker unavailable", level: "critical" }); }
      }
      setItems(next); setLoaded(true);
    })();
  }, []);

  if (!loaded) return <section className="dashboard-status" aria-label="Quick status"><span className="dashboard-status-loading">Checking status…</span></section>;
  const critical = items.filter(item => item.level === "critical");
  const normal = items.filter(item => item.level === "normal");
  return <section className="dashboard-status" aria-label="Quick status">
    <div className="dashboard-status-head"><div><p className="eyebrow">QUICK STATUS</p><h2>{critical.length ? `${critical.length} item${critical.length === 1 ? "" : "s"} need attention` : "All monitored systems normal"}</h2></div>{items.some(item => item.label === "Monitoring") && <Link href="/tracker">Open tracker</Link>}</div>
    <div className="dashboard-status-groups">
      {[...critical, ...normal].map(item => <div className={`dashboard-status-item ${item.level}`} key={item.label}><span className="dashboard-status-dot"/><span><strong>{item.label}</strong><small>{item.detail}</small></span><b>{item.level === "critical" ? "Critical" : "Normal"}</b></div>)}
    </div>
  </section>;
}
