"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icons } from "@/lib/icons";
import { Card } from "@/components/ui/card";
import { primeAccountSession } from "@/services/auth/session";
import BrandLogo from "@/components/brand/BrandLogo";
import { notifyError } from "@/lib/notify";
import { captureClientEvent } from "@/lib/posthog-client";
import { FcGoogle } from "react-icons/fc";
import { Button } from "@/components/ui/button";

export default function LoginScreen() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [invite, setInvite] = useState("");
  const signInRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setInvite(query.get("invite") ?? "");
    const message = query.get("error");
    if (message) notifyError(message);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!username.trim() || !password) { notifyError("Enter a username and password to continue."); return; }
    setPending(true);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username, password }) });
      const result = await response.json() as { user?: { username:string; accountId:string; role?:"admin"|"user" }; error?:string };
      if (!response.ok || !result.user) { notifyError(result.error || "Incorrect username or password."); return; }
      const user=result.user;
      // The cookie is set, but this tab may still hold the signed-out session
      // memo from before sign-in. Prime it, or the shell bounces back to /login.
      primeAccountSession({
        username: user.username,
        accountId: user.accountId,
        role: user.role === "admin" ? "admin" : "user",
        signedInAt: new Date().toISOString(),
        modules: [],
      });
      captureClientEvent("user_signed_in", { method: "password", role: user.role === "admin" ? "admin" : "user" });
      router.replace(user.role === "admin" ? "/admin" : "/dashboard");
      router.refresh();
    } catch {
      notifyError("Sign-in could not be completed.", "Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return <main className="login-page">
    <section className="login-visual">
      <Link className="login-brand" href="/" aria-label="RAMSport home"><BrandLogo className="brand-logo-mark"/><div><strong>RAMSport</strong><span>Engineering Suite</span></div></Link>
      <div className="visual-copy">
        <span className="secure-pill"><Icons.shield/> Engineering confidence, built in</span>
        <h1>Reliability decisions.<br/><em>Clearly connected.</em></h1>
        <p>Integrated reliability, availability, maintainability and safety engineering.</p>
        <div className="standard-row"><span>EN 50126</span><span>IEC 61078</span><span>IEC 61025</span><span>MIL-STD-882E</span></div>
      </div>
      <div className="network-art" aria-hidden="true"><svg viewBox="0 0 800 430"><path d="M50 290H190V170H325V260H470V115H650V235H770"/><path d="M190 290v65h280v-95M325 170V90h145v25"/><circle cx="190" cy="170" r="12"/><circle cx="325" cy="260" r="12"/><circle cx="470" cy="115" r="12"/><circle cx="650" cy="235" r="12"/></svg></div>
      <small className="login-footer">© 2026 RAMSport · Engineering systems you can trust</small>
    </section>
    <section className="login-panel">
      <Card className="login-card"><form onSubmit={submit}>
        <Link className="login-back" href="/">← Back to overview</Link>
        <Link className="mobile-brand" href="/" aria-label="RAMSport home"><BrandLogo className="brand-logo-mark"/><strong>RAMSport</strong></Link>
        <p className="eyebrow">SECURE ACCESS</p><h2>Welcome back</h2><p className="muted">Sign in to continue to RAMSport.</p>
        <label>Username<input value={username} onChange={event => setUsername(event.target.value)} placeholder="Enter your username" autoComplete="username"/></label>
        <label>Password<div className="password-field"><input type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password"/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></div></label>
        <button className="primary-button login-button" type="submit" disabled={pending} ref={signInRef}>{pending ? "Signing in…" : "Sign in"} <span>→</span></button>
      </form>
      <div className="oauth-buttons" aria-label="Sign in with Google or Microsoft">
        <Button asChild variant="outline" className="login-oauth-button flex w-full items-center gap-2">
          <a href={`/api/auth/google${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`}>
            <FcGoogle className="size-5" />
            <span className="flex flex-1 justify-center">Continue with Google</span>
          </a>
        </Button>
        <Button asChild variant="outline" className="login-oauth-button flex w-full items-center gap-2">
          <a href={`/api/auth/microsoft${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`}>
            <span className="microsoft-icon" aria-hidden="true"><i/><i/><i/><i/></span>
            <span className="flex flex-1 justify-center">Continue with Microsoft</span>
          </a>
        </Button>
      </div>
      <aside className="login-tester cloud-access" aria-label="Sign in with your cloud account">
        <div className="login-tester-head">
          <span className="login-tester-badge">Cloud sign-in</span>
          <span className="login-tester-note">Choose your work account</span>
        </div>
        <div className="cloud-access-options">
          <a className="cloud-access-option google-option" href={`/api/auth/google${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`}>
            <span className="cloud-access-icon google-icon" aria-hidden="true">G</span>
            <span><strong>Continue with Google</strong><small>Google Drive · Gmail or Google Workspace</small></span>
            <span className="cloud-access-arrow" aria-hidden="true">→</span>
          </a>
          <a className="cloud-access-option microsoft-option" href={`/api/auth/microsoft${invite ? `?invite=${encodeURIComponent(invite)}` : ""}`}>
            <span className="cloud-access-icon microsoft-icon" aria-hidden="true"><i/><i/><i/><i/></span>
            <span><strong>Continue with Microsoft</strong><small>OneDrive · personal or work account</small></span>
            <span className="cloud-access-arrow" aria-hidden="true">→</span>
          </a>
        </div>
        <p className="cloud-access-note">Use Google Drive or Microsoft OneDrive to keep engineering files with your organization.</p>
      </aside>
    </Card>
    </section>
  </main>;
}
