"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { Icons } from "@/lib/icons";
import { AppDialogProvider, useAppDialog } from "@/components/ui/app-dialog";
import { AccountSession, getAccountSession } from "@/services/auth/session";
import BrandLogo from "@/components/brand/BrandLogo";
import { createUser, isBuiltInAccount, listUsers, removeUser, StoredUser, USERS_UPDATED_EVENT } from "@/services/auth/users";
import { notifyError } from "@/lib/notify";

function formatCreated(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

type SubscriberAccess = { email: string; emailKey: string; provider?: "google" | "microsoft"; createdAt: string; createdBy: string };
type ContactEnquiry = { id: string; name: string; organisation: string; email: string; query: string; createdAt: string; status: "new" };

export default function AdminPage() {
  // The dialog context must exist above the component that calls
  // `useAppDialog`, including during server rendering of this client page.
  return <AppDialogProvider><AdminContent/></AppDialogProvider>;
}

function AdminContent() {
  const router = useRouter();
  const dialog = useAppDialog();
  const [session, setSession] = useState<AccountSession | null>(null);
  const [users, setUsers] = useState<StoredUser[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberAccess[]>([]);
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [subscriberEmail, setSubscriberEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let refresh = () => {};
    void (async () => {
      const stored = await getAccountSession();
      if (!active) return;
      if (!stored) { router.replace("/login"); return; }
      if (stored.role !== "admin") { router.replace("/dashboard"); return; }
      setSession(stored);
      refresh = () => {
        void Promise.all([
          listUsers(),
          fetch("/api/admin/subscribers", { cache: "no-store" }).then(async response => {
            const result = await response.json() as { subscribers?: SubscriberAccess[]; error?: string };
            if (!response.ok) throw new Error(result.error || "Subscriber access could not be read.");
            return result.subscribers ?? [];
          }),
          fetch("/api/admin/enquiries", { cache: "no-store" }).then(async response => {
            const result = await response.json() as { enquiries?: ContactEnquiry[]; error?: string };
            if (!response.ok) throw new Error(result.error || "Enquiries could not be read.");
            return result.enquiries ?? [];
          }),
        ])
          .then(([users, subscribers, enquiries]) => { if (active) { setUsers(users); setSubscribers(subscribers); setEnquiries(enquiries); } })
          .catch((issue: unknown) => { if (active) notifyError(issue instanceof Error ? issue.message : "The user directory could not be read."); });
      };
      refresh();
      window.addEventListener(USERS_UPDATED_EVENT, refresh);
    })();
    return () => { active = false; window.removeEventListener(USERS_UPDATED_EVENT, refresh); };
  }, [router]);

  async function addUser(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    setNotice("");
    setBusy(true);
    try {
      const created = await createUser({ username, password, createdBy: session.username });
      setUsers(await listUsers());
      setUsername("");
      setPassword("");
      setNotice(`${created.username} can now sign in to RAMSport.`);
    } catch (issue) {
      notifyError(issue instanceof Error ? issue.message : "The user could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(target: StoredUser) {
    if (!session) return;
    const confirmed = await dialog.confirm({
      title: `Remove ${target.username}`,
      message: "They will no longer be able to sign in. Their saved diagrams will remain available in their project files.",
      confirmLabel: "Remove user",
      tone: "danger",
    });
    if (!confirmed) return;
    setNotice("");
    try {
      await removeUser(target.id, session.accountId);
      setUsers(await listUsers());
      setNotice(`${target.username} was removed.`);
    } catch (issue) {
      notifyError(issue instanceof Error ? issue.message : "The user could not be removed.");
    }
  }

  async function authorizeCloudSubscriber(event: FormEvent) {
    event.preventDefault(); setNotice(""); setBusy(true);
    try {
      const response = await fetch("/api/admin/subscribers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: subscriberEmail }) });
      const result = await response.json() as { access?: SubscriberAccess; emailSent?: boolean; error?: string };
      if (!response.ok || !result.access) throw new Error(result.error || "Subscriber access could not be added.");
      setSubscribers(current => [...current.filter(item => item.emailKey !== result.access!.emailKey), result.access!]);
      setSubscriberEmail("");
      setNotice(`${result.access.email} can now sign in with Google or Microsoft. ${result.emailSent ? "Access instructions were emailed." : "Email was not sent; share the login page with this user."}`);
    } catch (issue) { notifyError(issue instanceof Error ? issue.message : "Subscriber access could not be added."); } finally { setBusy(false); }
  }

  async function revokeCloudSubscriber(target: SubscriberAccess) {
    const confirmed = await dialog.confirm({ title: `Revoke ${target.email}`, message: "They will no longer be able to sign in to RAMSport. Their cloud files remain in their own account.", confirmLabel: "Revoke access", tone: "danger" });
    if (!confirmed) return;
    const response = await fetch("/api/admin/subscribers", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: target.email }) });
    const result = await response.json() as { error?: string };
    if (!response.ok) { notifyError(result.error || "Subscriber access could not be revoked."); return; }
    setSubscribers(current => current.filter(item => item.emailKey !== target.emailKey));
    setNotice(`${target.email} can no longer sign in.`);
  }

  if (!session || session.role !== "admin") return <div className="boot-screen"><BrandLogo className="brand-logo-small"/><span>Checking access…</span></div>;

  return (
    <AppShell title="User Management" eyebrow="ADMINISTRATION">
      <main className="admin-users" aria-label="RAMSport user management">
        <div className="admin-users-grid">
          <section className="admin-users-card">
            <h2>Add a user</h2>
            <p className="admin-hint">Create a separate username and password for shared account access. Store and share the credentials securely.</p>
            {notice && <div className="admin-success" role="status">{notice}</div>}
            <form onSubmit={addUser}>
              <label>Username
                <input value={username} onChange={event => setUsername(event.target.value)} placeholder="e.g. ramesh.k" autoComplete="off" autoCapitalize="none" spellCheck={false}/>
              </label>
              <label>Password
                <input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 12 characters" autoComplete="new-password"/>
              </label>
              <label>Access level<input value="Standard user" readOnly aria-readonly="true"/></label>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? "Adding…" : "Add user"} <Icons.plus/></button>
            </form>
          </section>
          <section className="admin-users-card">
            <h2>Cloud subscribers <span className="admin-role">{subscribers.length}</span></h2>
            <p className="admin-hint">Approve the user's exact email address. They sign in with their normal Google or Microsoft account and keep project files in their own Drive or OneDrive. Access instructions are emailed when mail delivery is configured.</p>
            <form onSubmit={authorizeCloudSubscriber}>
              <label>Subscriber email<input type="email" value={subscriberEmail} onChange={event => setSubscriberEmail(event.target.value)} placeholder="customer@example.com" autoComplete="email" required/></label>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? "Authorizing…" : "Authorize subscriber"} <Icons.plus/></button>
            </form>
            <ul className="admin-user-list">
              {subscribers.map(subscriber => <li className="admin-user-row" key={subscriber.emailKey}>
                <span className="admin-user-avatar">{subscriber.provider === "google" ? "G" : subscriber.provider === "microsoft" ? "M" : "@"}</span>
                <span className="admin-user-copy"><strong>{subscriber.email}</strong><small>{subscriber.provider === "google" ? "Google Drive" : subscriber.provider === "microsoft" ? "Microsoft OneDrive" : "Cloud provider selected at sign-in"}</small></span>
                <span className="admin-role">Active</span>
                <button className="admin-remove" type="button" onClick={() => void revokeCloudSubscriber(subscriber)} aria-label={`Revoke ${subscriber.email}`} title={`Revoke ${subscriber.email}`}><Icons.logout/></button>
              </li>)}
            </ul>
          </section>
          <section className="admin-users-card">
            <h2>Accounts <span className="admin-role">{users.length}</span></h2>
            <p className="admin-hint">Administrators can add and remove users. Standard users only see the engineering tools.</p>
            <ul className="admin-user-list">
              {users.map(user => {
                const privileged = user.role === "admin";
                const removable = user.id !== session.accountId && !isBuiltInAccount(user);
                return <li className="admin-user-row" key={user.id}>
                  <span className={`admin-user-avatar${privileged ? " admin" : ""}`}>{user.username.slice(0, 2).toUpperCase()}</span>
                  <span className="admin-user-copy">
                    <strong>{user.username}</strong>
                    <small>Added {formatCreated(user.createdAt)}{user.createdBy !== "system" ? ` by ${user.createdBy}` : ""}</small>
                  </span>
                  <span className={`admin-role${privileged ? " admin" : ""}`}>{privileged ? "Admin" : "User"}</span>
                  <button className="admin-remove" type="button" onClick={() => void deleteUser(user)} disabled={!removable} aria-label={removable ? `Remove ${user.username}` : "This account cannot be removed"} title={removable ? `Remove ${user.username}` : "This account cannot be removed"}>
                    <Icons.logout/>
                  </button>
                </li>;
              })}
            </ul>
          </section>
          <section className="admin-users-card">
            <h2>Website enquiries <span className="admin-role">{enquiries.length}</span></h2>
            <p className="admin-hint">Messages submitted through the public website appear here for administrator follow-up.</p>
            <ul className="admin-user-list">
              {enquiries.length ? enquiries.map(enquiry => <li className="admin-user-row" key={enquiry.id}>
                <span className="admin-user-avatar">{enquiry.name.slice(0, 2).toUpperCase()}</span>
                <span className="admin-user-copy"><strong>{enquiry.name}{enquiry.organisation ? ` — ${enquiry.organisation}` : ""}</strong><small>{enquiry.email} · {formatCreated(enquiry.createdAt)}<br/>{enquiry.query}</small></span>
                <a className="admin-role" href={`mailto:${encodeURIComponent(enquiry.email)}`}>Reply</a>
              </li>) : <li className="admin-user-row"><span className="admin-user-copy"><strong>No enquiries yet</strong><small>New website enquiries will appear here.</small></span></li>}
            </ul>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
