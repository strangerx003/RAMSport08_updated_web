"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/layout/AppShell";
import FileManager from "@/components/files/FileManager";

export default function Dashboard() {
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    void fetch("/api/cloud/status", { cache: "no-store" })
      .then(async response => response.ok ? response.json() as Promise<{ connection?: unknown }> : null)
      .then(result => setConnected(Boolean(result?.connection)))
      .catch(() => setConnected(false));
  }, []);
  return <AppShell title="Files" hideHeader>
    {connected === false && <section role="status" style={{ padding: "20px 24px", borderBottom: "1px solid #cbd5e1", background: "#f0f9fc" }}>
      <strong>Connect your cloud storage to save project files.</strong>
      <p style={{ margin: "8px 0" }}>Choose the Google Drive or OneDrive account where your files should stay.</p>
      <a href="/api/cloud/connect/google" style={{ marginRight: 20, color: "#007f96" }}>Connect Google Drive</a>
      <a href="/api/cloud/connect/microsoft" style={{ color: "#007f96" }}>Connect OneDrive</a>
    </section>}
    <FileManager/>
  </AppShell>;
}
