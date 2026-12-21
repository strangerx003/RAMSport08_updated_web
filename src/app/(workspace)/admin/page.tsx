"use client";

import { FormEvent, Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { Icons } from "@/lib/icons";
import { AppDialogProvider, useAppDialog } from "@/components/ui/app-dialog";
import { AccountSession, getAccountSession } from "@/services/auth/session";
import BrandLogo from "@/components/brand/BrandLogo";
import { createUser, listUsers, removeUser, setUserActive, StoredUser, USERS_UPDATED_EVENT } from "@/services/auth/users";
import { notifyError } from "@/lib/notify";
import { ExcelColumnFilter, excelFilterMatches, sortRowsBy, type ExcelSortState } from "@/components/ui/excel-column-filter";

function formatCreated(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function providerLabel(provider?: "google" | "microsoft") {
  return provider === "google" ? "Google Drive" : provider === "microsoft" ? "Microsoft OneDrive" : "External account";
}

type SubscriberAccess = { email: string; emailKey: string; provider?: "google" | "microsoft"; modules?: string[]; expiresAt?: string; active?: boolean; createdAt: string; createdBy: string };
const MODULE_OPTIONS = [["rbd", "RBD"], ["fta", "FTA"], ["weibull", "Weibull Analysis"], ["mil-std-217f", "MIL-STD-217F"], ["fmeca", "FMECA"], ["lcc-pm", "LCC-PM"], ["lcc-cm", "LCC-CM"], ["spare-parts", "Spare Parts Analysis"], ["rcil", "RCL"], ["scil", "SCL"]] as const;
const MODULE_LABELS = new Map<string, string>(MODULE_OPTIONS.map(([value, label]) => [value, label]));
type EnquiryStatus = "new" | "approved" | "rejected";
type EnquiryReply = { id: string; body: string; subject: string; messageId: string; sentAt: string; sentBy: string };
type ContactEnquiry = { id: string; name: string; organisation: string; email: string; query: string; createdAt: string; status: EnquiryStatus; approvedEmails?: string[]; confirmationMessageId?: string; replies?: EnquiryReply[] };
type EnquiryGrant = { email: string; inviteUrl: string | null; expiresAt: string | null; emailSent: boolean; error: string | null };

function durationExpiry(amountText: string, unit: string): string {
  const amount = Number(amountText);
  const hours = amount * ({ hours: 1, days: 24, weeks: 168, months: 730 }[unit] ?? 0);
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 365 * 10) throw new Error("Enter an access duration between 1 hour and 10 years.");
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

function remainingAccess(expiresAt: string, now: number): string {
  const milliseconds = new Date(expiresAt).getTime() - now;
  if (milliseconds <= 0) return "Expired";
  const hours = Math.ceil(milliseconds / 3_600_000);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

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
  const [subscriberFilters, setSubscriberFilters] = useState<Record<string, string>>({});
  const [subscriberSort, setSubscriberSort] = useState<ExcelSortState>(null);
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [subscriberEmail, setSubscriberEmail] = useState("");
  const [subscriberModules, setSubscriberModules] = useState<string[]>([]);
  const [subscriberValidity, setSubscriberValidity] = useState("1");
  const [validityUnit, setValidityUnit] = useState("months");
  const [now, setNow] = useState(() => Date.now());
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminView, setAdminView] = useState<"local" | "external" | "enquiries">("external");
  const [subscriberQuery, setSubscriberQuery] = useState("");
  const [expandedSubscriber, setExpandedSubscriber] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<ContactEnquiry | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [replyMinimized, setReplyMinimized] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);

  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(timer); }, []);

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

  async function toggleBuiltIn(target: StoredUser) {
    try { await setUserActive(target.id, !target.active); setUsers(await listUsers()); setNotice(`${target.username} is now ${target.active ? "enabled" : "restricted"}.`); }
    catch (issue) { notifyError(issue instanceof Error ? issue.message : "The account status could not be changed."); }
  }

  async function authorizeCloudSubscriber(event: FormEvent) {
    event.preventDefault(); setNotice(""); setBusy(true);
    try {
      const response = await fetch("/api/admin/subscribers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: subscriberEmail, modules: subscriberModules, expiresAt: durationExpiry(subscriberValidity, validityUnit) }) });
      const result = await response.json() as { access?: SubscriberAccess; inviteUrl?: string; emailSent?: boolean; error?: string; deliveryError?: string };
      if (!response.ok || !result.access) throw new Error(result.error || "Subscriber access could not be added.");
      setSubscribers(current => [...current.filter(item => item.emailKey !== result.access!.emailKey), result.access!]);
      setSubscriberEmail("");
      setSubscriberModules([]);
      setSubscriberValidity("1");
      setValidityUnit("months");
      setNotice(`${result.access.email} was approved${result.emailSent ? " and a confirmation link was emailed" : `. Share this link manually: ${result.inviteUrl ?? "(not available)"}`}.`);
      if (!result.emailSent) notifyError("Confirmation email could not be sent.", result.deliveryError ?? "Share the invitation link shown on this page.");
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

  function resetSubscriberForm() {
    setSubscriberEmail("");
    setSubscriberModules([]);
    setSubscriberValidity("1");
    setValidityUnit("months");
  }

  async function editCloudSubscriber(target: SubscriberAccess) {
    const value = await dialog.prompt({ title: `Edit access for ${target.email}`, message: "Enter module keys separated by commas. Files and Data Register remain available by default.", label: "Modules", placeholder: "rbd, fta, fmeca", confirmLabel: "Save access" });
    if (value === null) return;
    const modules = value.split(",").map(item => item.trim()).filter(Boolean);
    try {
      const response = await fetch("/api/admin/subscribers", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: target.email, modules }) });
      const result = await response.json() as { access?: SubscriberAccess; error?: string };
      if (!response.ok || !result.access) throw new Error(result.error || "Subscriber access could not be updated.");
      setSubscribers(current => current.map(item => item.emailKey === target.emailKey ? result.access! : item));
      setNotice(`${target.email} access was updated.`);
    } catch (issue) { notifyError(issue instanceof Error ? issue.message : "Subscriber access could not be updated."); }
  }

  function openReplyCompose(target: ContactEnquiry) {
    setReplyTarget(target);
    setReplyBody("");
    setReplyError("");
    setReplyMinimized(false);
    setQuoteOpen(false);
  }

  function closeReplyCompose() {
    setReplyTarget(null);
    setReplyBody("");
    setReplyError("");
    setReplyMinimized(false);
    setQuoteOpen(false);
  }

  async function sendEnquiryReply() {
    if (!replyTarget || replyBusy) return;
    const message = replyBody.trim();
    if (!message) { setReplyError("Write a reply before sending."); return; }
    setReplyBusy(true);
    setReplyError("");
    try {
      const response = await fetch(`/api/admin/enquiries/${encodeURIComponent(replyTarget.id)}/reply`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) });
      const result = await response.json() as { enquiry?: ContactEnquiry; reply?: EnquiryReply; error?: string };
      if (!response.ok || !result.enquiry) throw new Error(result.error || "The reply could not be sent.");
      setEnquiries(current => current.map(item => item.id === result.enquiry!.id ? result.enquiry! : item));
      setNotice(`Reply sent to ${replyTarget.email}.`);
      closeReplyCompose();
    } catch (issue) {
      setReplyError(issue instanceof Error ? issue.message : "The reply could not be sent.");
    } finally {
      setReplyBusy(false);
    }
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

  function subscriberModulesText(subscriber: SubscriberAccess) {
    return subscriber.modules?.length
      ? `${subscriber.modules.length} module${subscriber.modules.length === 1 ? "" : "s"} (${subscriber.modules.map(value => MODULE_LABELS.get(value) ?? value).join(", ")})`
      : "Files & Data Register";
  }
  function subscriberValidityText(subscriber: SubscriberAccess) {
    return subscriber.expiresAt ? remainingAccess(subscriber.expiresAt, now) : "No expiry set";
  }
  function subscriberIsExpired(subscriber: SubscriberAccess) {
    return subscriber.active === false || Boolean(subscriber.expiresAt && new Date(subscriber.expiresAt).getTime() <= now);
  }

  const visibleSubscribers = sortRowsBy(
    subscribers.filter((subscriber) => {
      if (!subscriber.email.toLowerCase().includes(subscriberQuery.toLowerCase())) return false;
      return excelFilterMatches(subscriberFilters.subscriber ?? "", subscriber.email) &&
        excelFilterMatches(subscriberFilters.modules ?? "", subscriberModulesText(subscriber)) &&
        excelFilterMatches(subscriberFilters.validity ?? "", subscriberValidityText(subscriber)) &&
        excelFilterMatches(subscriberFilters.status ?? "", subscriberIsExpired(subscriber) ? "Expired" : "Active");
    }),
    subscriberSort,
    (subscriber, key) => {
      if (key === "subscriber") return subscriber.email;
      if (key === "modules") return subscriberModulesText(subscriber);
      if (key === "validity") return subscriberValidityText(subscriber);
      if (key === "status") return subscriberIsExpired(subscriber) ? "Expired" : "Active";
      return "";
    },
  );

  return (
    <AppShell title="User Management" pathRoot={{ label: "Administration" }} hideHeader>
      <main className="admin-users" aria-label="RAMSport user management">
        <div className="admin-page-intro"><h1>User Management</h1><p>Configure external subscribers and module permissions.</p></div>
        <nav className="admin-view-nav" aria-label="Administration sections">
          <button type="button" className={adminView === "local" ? "active" : ""} onClick={() => setAdminView("local")}>Local Accounts {users.length > 0 && <span className="admin-tab-count">{users.length}</span>}</button>
          <button type="button" className={adminView === "external" ? "active" : ""} onClick={() => setAdminView("external")}>External Subscribers {subscribers.length > 0 && <span className="admin-tab-count">{subscribers.length}</span>}</button>
          <button type="button" className={adminView === "enquiries" ? "active" : ""} onClick={() => setAdminView("enquiries")}>Website Enquiries {enquiries.length > 0 && <span className="admin-tab-count">{enquiries.length}</span>}</button>
        </nav>
        {notice && <div className="admin-success admin-page-notice" role="status">{notice}</div>}
        <div className="admin-users-grid">
          <section className="admin-users-card admin-create-card" data-admin-panel="local" data-active={adminView === "local"}>
            <div className="admin-card-heading"><div><h2>Add a user</h2><span className="admin-card-subtitle">Local accounts</span></div></div>
            <p className="admin-hint">Use this only for users who need a RAMSport username and password. Google/Microsoft users should be added in the Cloud subscriber panel.</p>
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
          <section className="admin-users-card admin-directory-card" data-admin-panel="external" data-active={adminView === "external"}>
            <div className="admin-card-heading"><div><h2>Active Subscribers Directory</h2></div></div>
            <div className="admin-directory-toolbar">
              <label className="admin-directory-search"><Icons.search/><input aria-label="Search external subscribers" value={subscriberQuery} onChange={event => setSubscriberQuery(event.target.value)} placeholder="Search"/></label>
              <button className="admin-action admin-invite" type="button" onClick={() => document.querySelector<HTMLInputElement>('.admin-subscriber-card input[type="email"]')?.focus()}>+ Invite</button>
            </div>
            <div className="admin-subscriber-table-wrap">
              <table className="admin-subscriber-table">
                <thead><tr><th><ExcelColumnFilter label="Subscriber" values={subscribers.map(subscriber => subscriber.email)} value={subscriberFilters.subscriber ?? ""} onChange={value => setSubscriberFilters(current => ({ ...current, subscriber: value }))} onSort={direction => setSubscriberSort({ key: "subscriber", direction })}/></th><th><ExcelColumnFilter label="Modules" values={subscribers.map(subscriber => subscriberModulesText(subscriber))} value={subscriberFilters.modules ?? ""} onChange={value => setSubscriberFilters(current => ({ ...current, modules: value }))} onSort={direction => setSubscriberSort({ key: "modules", direction })}/></th><th><ExcelColumnFilter label="Validity" values={subscribers.map(subscriber => subscriberValidityText(subscriber))} value={subscriberFilters.validity ?? ""} onChange={value => setSubscriberFilters(current => ({ ...current, validity: value }))} onSort={direction => setSubscriberSort({ key: "validity", direction })}/></th><th><ExcelColumnFilter label="Status" values={subscribers.map(subscriber => subscriberIsExpired(subscriber) ? "Expired" : "Active")} value={subscriberFilters.status ?? ""} onChange={value => setSubscriberFilters(current => ({ ...current, status: value }))} onSort={direction => setSubscriberSort({ key: "status", direction })}/></th><th>Actions</th></tr></thead>
                <tbody>
                  {visibleSubscribers.length ? visibleSubscribers.map(subscriber => {
                    const expired = subscriber.active === false || Boolean(subscriber.expiresAt && new Date(subscriber.expiresAt).getTime() <= now);
                    const modules = subscriber.modules?.length ? `${subscriber.modules.length} module${subscriber.modules.length === 1 ? "" : "s"} (${subscriber.modules.map(value => MODULE_LABELS.get(value) ?? value).join(", ")})` : "Files & Data Register";
                    const expanded = expandedSubscriber === subscriber.emailKey;
                    const toggle = () => setExpandedSubscriber(current => current === subscriber.emailKey ? null : subscriber.emailKey);
                    return <Fragment key={subscriber.emailKey}>
                      <tr
                        className={`admin-subscriber-row${expanded ? " is-selected" : ""}`}
                        tabIndex={0}
                        aria-expanded={expanded}
                        onClick={toggle}
                        onKeyDown={event => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); toggle(); } }}
                      >
                        <td className="admin-subscriber-cell"><strong title={providerLabel(subscriber.provider)}>{subscriber.email}</strong></td>
                        <td className="admin-modules-cell">{modules}</td>
                        <td className="admin-validity-cell">{subscriber.expiresAt ? <><strong>{remainingAccess(subscriber.expiresAt, now)}</strong><small>Until {new Date(subscriber.expiresAt).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}</small></> : "No expiry set"}</td>
                        <td><span className={`admin-status${expired ? " expired" : ""}`}><i/>{expired ? "Expired" : "Active"}</span></td>
                        <td><span className="admin-row-actions" onClick={event => event.stopPropagation()}><button className="admin-action-link" type="button" onClick={() => void editCloudSubscriber(subscriber)}>Edit</button><button className="admin-action-link danger" type="button" onClick={() => void revokeCloudSubscriber(subscriber)}>Revoke</button></span></td>
                      </tr>
                      {expanded && <tr className="admin-subscriber-detail-row">
                        <td colSpan={5}>
                          <div className="admin-subscriber-detail">
                            <div className="admin-subscriber-detail-head">
                              <div><strong>{subscriber.email}</strong><small>{providerLabel(subscriber.provider)} · {expired ? "Expired" : "Active"} · {subscriber.expiresAt ? `until ${formatDate(subscriber.expiresAt)}` : "no expiry set"}</small></div>
                              <button className="admin-action-link" type="button" onClick={() => void editCloudSubscriber(subscriber)}>Change modules</button>
                            </div>
                            <div className="admin-access-chips" aria-label={`Modules available to ${subscriber.email}`}>
                              {MODULE_OPTIONS.map(([value, label]) => {
                                const granted = Boolean(subscriber.modules?.includes(value));
                                return <span key={value} className={`admin-access-chip${granted ? " granted" : " off"}`}><i aria-hidden="true">{granted ? "✓" : "–"}</i>{label}</span>;
                              })}
                              <span className="admin-access-chip granted always"><i aria-hidden="true">✓</i>Files</span>
                              <span className="admin-access-chip granted always"><i aria-hidden="true">✓</i>Data Register</span>
                            </div>
                          </div>
                        </td>
                      </tr>}
                    </Fragment>;
                  }) : <tr><td className="admin-empty" colSpan={5}>{subscribers.length ? "No subscribers match these filters." : "No external subscribers yet."}</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="admin-directory-footer"><span>{visibleSubscribers.length ? `1–${visibleSubscribers.length}` : "0"} of {subscribers.length} external subscriber{subscribers.length === 1 ? "" : "s"}</span>{subscribers.length > 1 && <span className="admin-pagination"><button type="button" disabled>Prev</button><span>/</span><button type="button" disabled>Next</button></span>}</div>
          </section>
          <section className="admin-users-card admin-subscriber-card" data-admin-panel="external" data-active={adminView === "external"}>
            <div className="admin-card-heading"><div><h2>Grant module access</h2><span className="admin-card-subtitle">Cloud subscribers ({subscribers.length})</span></div></div>
            <p className="admin-hint">Files and Data Register are always available. Select modules to grant access.</p>
            <form onSubmit={authorizeCloudSubscriber}>
              <label>Subscriber email<input type="email" value={subscriberEmail} onChange={event => setSubscriberEmail(event.target.value)} placeholder="customer@example.com" autoComplete="email" required/></label>
              <div className="admin-validity-input"><label htmlFor="access-duration">Access validity</label><div><input id="access-duration" type="number" min="1" step="1" value={subscriberValidity} onChange={event => setSubscriberValidity(event.target.value)} required/><select aria-label="Access duration unit" value={validityUnit} onChange={event => setValidityUnit(event.target.value)}><option value="hours">Hours</option><option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option></select></div></div>
              <fieldset className="admin-module-picker"><legend>Engineering modules</legend><div className="admin-module-toggles">{MODULE_OPTIONS.map(([value, label]) => { const enabled = subscriberModules.includes(value); return <label className="admin-toggle-row" key={value}><input type="checkbox" checked={enabled} onChange={event => setSubscriberModules(current => event.target.checked ? [...current, value] : current.filter(item => item !== value))}/><span className="admin-toggle" aria-hidden="true"><span/></span><span>{label}</span></label>; })}</div></fieldset>
              <div className="admin-form-actions"><button className="primary-button" type="submit" disabled={busy}>{busy ? "Saving…" : "Save subscriber"}</button><button className="admin-secondary-button" type="button" onClick={resetSubscriberForm}>Cancel</button></div>
            </form>
          </section>
          <section className="admin-users-card admin-accounts-card" data-admin-panel="local" data-active={adminView === "local"}>
            <div className="admin-card-heading"><div><h2>Accounts</h2><span className="admin-card-subtitle">Directory · {users.length}</span></div></div>
            <p className="admin-hint">Administrators can add and remove users. Standard users only see the engineering tools.</p>
            <ul className="admin-user-list">
              {users.map(user => {
                const privileged = user.role === "admin";
                const removable = user.id !== session.accountId;
                return <li className="admin-user-row" key={user.id}>
                  <span className={`admin-user-avatar${privileged ? " admin" : ""}`}>{user.username.slice(0, 2).toUpperCase()}</span>
                  <span className="admin-user-copy">
                    <strong>{user.username}</strong>
                    <small>Added {formatCreated(user.createdAt)}{user.createdBy !== "system" ? ` by ${user.createdBy}` : ""}</small>
                  </span>
                  <span className={`admin-role${privileged ? " admin" : ""}`}>{privileged ? "Admin" : user.active ? "User" : "Restricted"}</span>
                  {user.usernameKey === "test" ? <button className="admin-action" type="button" onClick={() => void toggleBuiltIn(user)}>{user.active ? "Restrict" : "Enable"}</button> : <button className="admin-remove" type="button" onClick={() => void deleteUser(user)} disabled={!removable} aria-label={removable ? `Remove ${user.username}` : "This account cannot be removed"} title={removable ? `Remove ${user.username}` : "This account cannot be removed"}><Icons.logout/></button>}
                </li>;
              })}
            </ul>
          </section>
          <section className="admin-users-card admin-enquiries-card" data-admin-panel="enquiries" data-active={adminView === "enquiries"}>
            <div className="admin-card-heading"><div><h2>Website enquiries</h2><span className="admin-card-subtitle">Requests · {enquiries.length}</span></div></div>
            <p className="admin-hint">Approve an enquiry to authorise that email and send a one-time confirmation link. The user then signs in with Google or Microsoft and grants access to a RAMSport folder in their own Drive or OneDrive. For a group, add extra addresses when approving. Use Reply to write back here — it is emailed from the shared RAMSport mailbox and stays in the original thread.</p>
            <ul className="admin-user-list">
              {enquiries.length ? enquiries.map(enquiry => <li className="admin-user-row admin-enquiry-row" key={enquiry.id}>
                <span className="admin-user-avatar">{enquiry.name.slice(0, 2).toUpperCase()}</span>
                <span className="admin-user-copy">
                  <strong>{enquiry.name}{enquiry.organisation ? ` — ${enquiry.organisation}` : ""}</strong>
                  <small>{enquiry.email} · {formatCreated(enquiry.createdAt)}{enquiry.approvedEmails?.length ? ` · approved: ${enquiry.approvedEmails.join(", ")}` : ""}</small>
                  <small className="admin-enquiry-query">{enquiry.query}</small>
                  {enquiry.replies?.length ? <span className="admin-enquiry-thread">
                    {enquiry.replies.map(reply => <span className="admin-enquiry-reply" key={reply.id}>
                      <span className="admin-enquiry-reply-dot" aria-hidden="true">↩</span>
                      <span className="admin-enquiry-reply-copy">
                        <small>Replied {formatCreated(reply.sentAt)}{reply.sentBy ? ` · ${reply.sentBy}` : ""}</small>
                        <span>{reply.body}</span>
                      </span>
                    </span>)}
                  </span> : null}
                </span>
                <span className={`admin-role ${enquiry.status === "approved" ? "approved" : enquiry.status === "rejected" ? "rejected" : ""}`}>{enquiry.status === "approved" ? "Approved" : enquiry.status === "rejected" ? "Rejected" : "New"}</span>
                <span className="admin-enquiry-actions">
                  {enquiry.status !== "approved" && <button type="button" className="admin-action" disabled={busy} onClick={() => void approveEnquiry(enquiry)}>Approve</button>}
                  {enquiry.status === "approved" && <button type="button" className="admin-action" disabled={busy} onClick={() => void resendEnquiryInvite(enquiry)}>Resend</button>}
                  {enquiry.status !== "rejected" && <button type="button" className="admin-action danger" disabled={busy} onClick={() => void rejectEnquiry(enquiry)}>Reject</button>}
                  <button type="button" className="admin-action admin-reply-button" onClick={() => openReplyCompose(enquiry)}>Reply</button>
                </span>
              </li>) : <li className="admin-user-row"><span className="admin-user-copy"><strong>No enquiries yet</strong><small>New website enquiries will appear here.</small></span></li>}
            </ul>
          </section>
        </div>
        {replyTarget && <section className={`enquiry-compose${replyMinimized ? " is-minimized" : ""}`} role="dialog" aria-label={`Reply to ${replyTarget.name}`}>
          <header className="enquiry-compose-head">
            <button className="enquiry-compose-minimize" type="button" onClick={() => setReplyMinimized(current => !current)} aria-label={replyMinimized ? "Expand reply" : "Minimise reply"} title={replyMinimized ? "Expand" : "Minimise"}>
              {replyMinimized ? "▢" : "–"}
            </button>
            <span className="enquiry-compose-title">Reply{replyMinimized ? ` to ${replyTarget.name}` : ""}</span>
            <button className="enquiry-compose-close" type="button" onClick={closeReplyCompose} aria-label="Close reply" title="Close">×</button>
          </header>
          {!replyMinimized && <div className="enquiry-compose-body">
            <div className="enquiry-compose-field"><span>To</span><strong>{replyTarget.email}</strong></div>
            <div className="enquiry-compose-field"><span>Subject</span><strong>Re: Your RAMSport enquiry</strong></div>
            <textarea
              className="enquiry-compose-input"
              value={replyBody}
              onChange={event => setReplyBody(event.target.value)}
              placeholder={`Reply to ${replyTarget.name}…`}
              aria-label={`Reply message to ${replyTarget.name}`}
              autoFocus
              disabled={replyBusy}
              onKeyDown={event => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void sendEnquiryReply(); } }}
            />
            <div className="enquiry-compose-quote">
              <div className="enquiry-compose-quote-head">
                <button type="button" className="enquiry-compose-quote-toggle" aria-expanded={quoteOpen} aria-label={quoteOpen ? "Hide quoted message" : "Show quoted message"} title={quoteOpen ? "Hide quoted message" : "Show quoted message"} onClick={() => setQuoteOpen(current => !current)}>•••</button>
                <span>On {formatCreated(replyTarget.createdAt)}, {replyTarget.name} wrote:</span>
              </div>
              {quoteOpen && <blockquote>{replyTarget.query}</blockquote>}
            </div>
            {replyError && <p className="enquiry-compose-error" role="alert">{replyError}</p>}
            <footer className="enquiry-compose-footer">
              <button className="primary-button enquiry-compose-send" type="button" disabled={replyBusy || !replyBody.trim()} onClick={() => void sendEnquiryReply()}>{replyBusy ? "Sending…" : "Send"}</button>
              <small className="enquiry-compose-hint">Emailed from the shared RAMSport mailbox as a reply in the original thread. Ctrl+Enter sends.</small>
            </footer>
          </div>}
        </section>}
      </main>
    </AppShell>
  );
}
