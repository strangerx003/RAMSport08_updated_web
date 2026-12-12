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

type SubscriberAccess = { email: string; emailKey: string; provider?: "google" | "microsoft"; modules?: string[]; createdAt: string; createdBy: string };
const MODULE_OPTIONS = [["rbd", "RBD"], ["fta", "FTA"], ["weibull", "Weibull Analysis"], ["mil-std-217f", "MIL-STD-217F"], ["fmeca", "FMECA"], ["lcc-pm", "LCC-PM"], ["lcc-cm", "LCC-CM"], ["spare-parts", "Spare Parts Analysis"]] as const;
type EnquiryStatus = "new" | "approved" | "rejected";
type ContactEnquiry = { id: string; name: string; organisation: string; email: string; query: string; createdAt: string; status: EnquiryStatus; approvedEmails?: string[] };
type EnquiryGrant = { email: string; inviteUrl: string | null; expiresAt: string | null; emailSent: boolean; error: string | null };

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
  const [subscriberModules, setSubscriberModules] = useState<string[]>([]);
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
      const response = await fetch("/api/admin/subscribers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: subscriberEmail, modules: subscriberModules }) });
      const result = await response.json() as { access?: SubscriberAccess; inviteUrl?: string; emailSent?: boolean; error?: string };
      if (!response.ok || !result.access) throw new Error(result.error || "Subscriber access could not be added.");
      setSubscribers(current => [...current.filter(item => item.emailKey !== result.access!.emailKey), result.access!]);
      setSubscriberEmail("");
      setSubscriberModules([]);
      setNotice(result.emailSent
        ? `${result.access.email} was approved and a confirmation link was emailed.`
        : `${result.access.email} was approved, but the email could not be sent. Share this link manually: ${result.inviteUrl ?? "(not available)"}`);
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

  async function approveEnquiry(target: ContactEnquiry) {
    const extras = await dialog.prompt({
      title: `Approve ${target.email}`,
      message: "The user receives a one-time confirmation link and signs in with Google or Microsoft to grant access to a RAMSport folder in their own Drive or OneDrive. For a group enquiry, add more addresses separated by commas.",
      label: "Additional emails (optional)",
      placeholder: "colleague@example.com, another@example.com",
      confirmLabel: "Approve & send",
    });
    if (extras === null) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/admin/enquiries/${encodeURIComponent(target.id)}/approve`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ emails: extras }) });
      const result = await response.json() as { enquiry?: ContactEnquiry; results?: EnquiryGrant[]; error?: string };
      if (!response.ok || !result.enquiry) throw new Error(result.error || "The enquiry could not be approved.");
      setEnquiries(current => current.map(item => item.id === result.enquiry!.id ? result.enquiry! : item));
      const grants = result.results ?? [];
      const sent = grants.filter(grant => grant.emailSent).length;
      const manual = grants.filter(grant => !grant.emailSent && grant.inviteUrl).map(grant => `${grant.email}: ${grant.inviteUrl}`).join("  ");
      setNotice(`Approved ${grants.length} ${grants.length === 1 ? "address" : "addresses"}; ${sent} emailed.${manual ? ` Share these links manually: ${manual}` : ""}`);
    } catch (issue) { notifyError(issue instanceof Error ? issue.message : "The enquiry could not be approved."); } finally { setBusy(false); }
  }

  async function resendEnquiryInvite(target: ContactEnquiry) {
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/admin/enquiries/${encodeURIComponent(target.id)}/resend`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const result = await response.json() as { results?: EnquiryGrant[]; error?: string };
      if (!response.ok) throw new Error(result.error || "The invitation could not be resent.");
      const grants = result.results ?? [];
      const sent = grants.filter(grant => grant.emailSent).length;
      const manual = grants.filter(grant => !grant.emailSent && grant.inviteUrl).map(grant => `${grant.email}: ${grant.inviteUrl}`).join("  ");
      setNotice(`Invitation resent to ${grants.length} ${grants.length === 1 ? "address" : "addresses"} (${sent} emailed).${manual ? ` Share manually: ${manual}` : ""}`);
    } catch (issue) { notifyError(issue instanceof Error ? issue.message : "The invitation could not be resent."); } finally { setBusy(false); }
  }

  async function rejectEnquiry(target: ContactEnquiry) {
    const confirmed = await dialog.confirm({ title: `Reject enquiry from ${target.name}`, message: "It will be marked as rejected. No email is sent.", confirmLabel: "Reject enquiry", tone: "danger" });
    if (!confirmed) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/admin/enquiries/${encodeURIComponent(target.id)}/reject`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const result = await response.json() as { enquiry?: ContactEnquiry; error?: string };
      if (!response.ok || !result.enquiry) throw new Error(result.error || "The enquiry could not be rejected.");
      setEnquiries(current => current.map(item => item.id === result.enquiry!.id ? result.enquiry! : item));
      setNotice(`Enquiry from ${target.name} was rejected.`);
    } catch (issue) { notifyError(issue instanceof Error ? issue.message : "The enquiry could not be rejected."); } finally { setBusy(false); }
  }

  if (!session || session.role !== "admin") return <div className="boot-screen"><BrandLogo className="brand-logo-small"/><span>Checking access…</span></div>;

  return (
    <AppShell title="User Management" eyebrow="ADMINISTRATION">
      <main className="admin-users" aria-label="RAMSport user management">
        <div className="admin-users-grid">
          <section className="admin-users-card">
            <h2>Add a user</h2>
            <p className="admin-hint">Use this only for users who need a RAMSport username and password. Google/Microsoft users should be added in the Cloud subscriber panel.</p>
            {notice && <div className="admin-success" role="status">{notice}</div>}
            <form onSubmit={addUser}>
              <label>Username
                <input value={username} onChange={event => setUsername(event.target.value)} placeholder="e.g. ramesh.k" autoComplete="off" autoCapitalize="none" spellCheck={false}/>
              </label>
              <label>Password
                <input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 12 characters" autoComplete="new-password"/>
              </label>
              <div className="admin-fixed-access"><span>Access level</span><strong>Standard user</strong><small>Administrator access is protected and cannot be created here.</small></div>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? "Adding…" : "Add user"} <Icons.plus/></button>
            </form>
          </section>
          <section className="admin-users-card">
            <h2>Cloud subscribers <span className="admin-role">{subscribers.length}</span></h2>
            <p className="admin-hint">Files and Data Register are always available. Select the engineering modules this user may access. The selection is stored server-side and can be changed later.</p>
            <form onSubmit={authorizeCloudSubscriber}>
              <label>Subscriber email<input type="email" value={subscriberEmail} onChange={event => setSubscriberEmail(event.target.value)} placeholder="customer@example.com" autoComplete="email" required/></label>
              <fieldset className="admin-module-picker"><legend>Engineering modules</legend>{MODULE_OPTIONS.map(([value, label]) => <label key={value}><input type="checkbox" checked={subscriberModules.includes(value)} onChange={event => setSubscriberModules(current => event.target.checked ? [...current, value] : current.filter(item => item !== value))}/>{label}</label>)}</fieldset>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? "Authorizing…" : "Authorize subscriber"} <Icons.plus/></button>
            </form>
            <ul className="admin-user-list">
              {subscribers.map(subscriber => <li className="admin-user-row" key={subscriber.emailKey}>
                <span className="admin-user-avatar">{subscriber.provider === "google" ? "G" : subscriber.provider === "microsoft" ? "M" : "@"}</span>
                <span className="admin-user-copy"><strong>{subscriber.email}</strong><small>{subscriber.provider === "google" ? "Google Drive" : subscriber.provider === "microsoft" ? "Microsoft OneDrive" : "Cloud provider selected at sign-in"} · {subscriber.modules?.length ? subscriber.modules.join(", ") : "legacy/all modules"}</small></span>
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
          <section className="admin-users-card admin-enquiries-card">
            <h2>Website enquiries <span className="admin-role">{enquiries.length}</span></h2>
            <p className="admin-hint">Approve an enquiry to authorise that email and send a one-time confirmation link. The user then signs in with Google or Microsoft and grants access to a RAMSport folder in their own Drive or OneDrive. For a group, add extra addresses when approving.</p>
            <ul className="admin-user-list">
              {enquiries.length ? enquiries.map(enquiry => <li className="admin-user-row admin-enquiry-row" key={enquiry.id}>
                <span className="admin-user-avatar">{enquiry.name.slice(0, 2).toUpperCase()}</span>
                <span className="admin-user-copy">
                  <strong>{enquiry.name}{enquiry.organisation ? ` — ${enquiry.organisation}` : ""}</strong>
                  <small>{enquiry.email} · {formatCreated(enquiry.createdAt)}{enquiry.approvedEmails?.length ? ` · approved: ${enquiry.approvedEmails.join(", ")}` : ""}</small>
                  <small className="admin-enquiry-query">{enquiry.query}</small>
                </span>
                <span className={`admin-role ${enquiry.status === "approved" ? "approved" : enquiry.status === "rejected" ? "rejected" : ""}`}>{enquiry.status === "approved" ? "Approved" : enquiry.status === "rejected" ? "Rejected" : "New"}</span>
                <span className="admin-enquiry-actions">
                  {enquiry.status !== "approved" && <button type="button" className="admin-action" disabled={busy} onClick={() => void approveEnquiry(enquiry)}>Approve</button>}
                  {enquiry.status === "approved" && <button type="button" className="admin-action" disabled={busy} onClick={() => void resendEnquiryInvite(enquiry)}>Resend</button>}
                  {enquiry.status !== "rejected" && <button type="button" className="admin-action danger" disabled={busy} onClick={() => void rejectEnquiry(enquiry)}>Reject</button>}
                  <a className="admin-action" href={`mailto:${encodeURIComponent(enquiry.email)}`}>Reply</a>
                </span>
              </li>) : <li className="admin-user-row"><span className="admin-user-copy"><strong>No enquiries yet</strong><small>New website enquiries will appear here.</small></span></li>}
            </ul>
          </section>
        </div>
      </main>
    </AppShell>
  );
}
