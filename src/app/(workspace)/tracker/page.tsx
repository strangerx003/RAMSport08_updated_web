"use client";

import { apiFetch } from "@/lib/api-client";

import { useEffect, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import { getAccountSession } from "@/services/auth/session";
import { useRouter } from "next/navigation";
import { notifyError } from "@/lib/notify";

type TrackerData = {
  application: { status: string; storage: string; uptimeSeconds: number };
  summary: { totalEvents: number; fileEvents: number; saves: number; activeLast24Hours: number; lastLogin?: { username: string; at: string; device?: string; ip?: string } | null };
  users: Array<{ username: string; role: string; activityCount: number; saves: number; files: number; lastActivity: string | null }>;
  activity: Array<{ at: string; username: string; action: string; resource: string; device?: string; ip?: string; outcome: string }>;
  subscription: { status: string; message: string };
};

const date = (value?: string | null) => value ? new Date(value).toLocaleString() : "—";

export default function TrackerPage() {
  const router = useRouter();
  const [data, setData] = useState<TrackerData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      const session = await getAccountSession();
      if (!session || session.role !== "admin") { router.replace("/dashboard"); return; }
      const response = await apiFetch("/api/admin/tracker", { cache: "no-store" });
      const result = await response.json() as TrackerData & { error?: string };
      if (!response.ok) { const message = result.error || "Tracker data could not be loaded."; setError(message); notifyError(message); return; }
      setData(result);
    })();
  }, [router]);

  if (error) return <AppShell title="Tracker" eyebrow="ADMINISTRATION"><main className="admin-users"><p>{error}</p></main></AppShell>;
  if (!data) return <AppShell title="Tracker" eyebrow="ADMINISTRATION"><main className="admin-users"><p>Loading tracker…</p></main></AppShell>;

  return <AppShell title="Application Tracker" eyebrow="ADMINISTRATION">
    <main className="admin-users">
      <div className="admin-users-grid">
        <section className="admin-users-card"><h2>Application status</h2><p><strong>{data.application.status}</strong> · {data.application.storage}</p><p className="admin-hint">Process uptime: {Math.floor(data.application.uptimeSeconds / 3600)}h {Math.floor(data.application.uptimeSeconds / 60) % 60}m. This is the current server process status.</p></section>
        <section className="admin-users-card"><h2>Activity summary</h2><p>{data.summary.totalEvents} tracked events · {data.summary.saves} saves · {data.summary.fileEvents} file events · {data.summary.activeLast24Hours} active users in 24 hours.</p><p className="admin-hint">Last login: {data.summary.lastLogin ? `${data.summary.lastLogin.username} at ${date(data.summary.lastLogin.at)} (${data.summary.lastLogin.device || "device not identified"}, ${data.summary.lastLogin.ip || "IP not available"})` : "No login recorded"}</p></section>
        <section className="admin-users-card"><h2>Users</h2><ul className="admin-user-list">{data.users.map(user => <li className="admin-user-row" key={user.username}><span className="admin-user-copy"><strong>{user.username}</strong><small>{user.role} · {user.activityCount} events · {user.files} files · {user.saves} saves · last activity {date(user.lastActivity)}</small></span></li>)}</ul></section>
        <section className="admin-users-card admin-enquiries-card"><h2>Recent activity</h2><ul className="admin-user-list">{data.activity.slice(0, 100).map((event, index) => <li className="admin-user-row" key={`${event.at}-${event.username}-${index}`}><span className="admin-user-copy"><strong>{event.username} · {event.action}</strong><small>{date(event.at)} · {event.resource} · {event.device || "device not identified"}{event.ip ? ` · ${event.ip}` : ""}</small></span><span className="admin-role">{event.outcome}</span></li>)}</ul></section>
        <section className="admin-users-card"><h2>Subscription monitoring</h2><p><strong>{data.subscription.status}</strong></p><p className="admin-hint">{data.subscription.message}</p></section>
      </div>
    </main>
  </AppShell>;
}

