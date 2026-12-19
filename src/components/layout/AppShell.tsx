"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { stripBasePath } from "@/lib/base-path";
import { clientStore } from "@/lib/client-store";
import { Icons } from "@/lib/icons";
import { folderHref, type DocumentContext } from "@/lib/document-context";
import { AccountSession, clearAccountSessionCache, getAccountSession, getCachedAccountSession } from "@/services/auth/session";
import { Skeleton } from "@/components/ui/skeleton";
import Avatar from "@/components/profile/Avatar";
import { AppDialogProvider } from "@/components/ui/app-dialog";
import { Breadcrumb, BreadcrumbEllipsis, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import BrandLogo from "@/components/brand/BrandLogo";
import { BellIcon, CheckCheckIcon } from "lucide-react";
import { loadAlerts, readAlertReadIds, writeAlertReadIds, type AppAlert } from "@/data/alerts";
import {
  FMECA_UPDATED_EVENT,
  LCC_CM_UPDATED_EVENT,
  LCC_PM_UPDATED_EVENT,
  MIL217F_UPDATED_EVENT,
  REGISTER_UPDATED_EVENT,
  SPARES_UPDATED_EVENT,
  WEIBULL_UPDATED_EVENT,
} from "@/data/workspace";

type NavigationItem = { href?: string; label: string; icon: typeof Icons.grid; planned?: boolean };

const nav: NavigationItem[] = [
  { href: "/dashboard", label: "Files", icon: Icons.grid },
  { href: "/data-register", label: "Data Register", icon: Icons.table },
  { href: "/rbd", label: "RBD", icon: Icons.rbd },
  { href: "/fta", label: "FTA", icon: Icons.fta },
  { href: "/weibull", label: "Weibull Analysis", icon: Icons.weibull },
  { href: "/mil-std-217f", label: "MIL-STD-217F", icon: Icons.chip },
  { href: "/fmeca", label: "FMECA", icon: Icons.matrix },
  { href: "/lcc-pm", label: "LCC-PM", icon: Icons.grid },
  { href: "/lcc-cm", label: "LCC-CM", icon: Icons.grid },
  { href: "/spare-parts", label: "Spare Parts Analysis", icon: Icons.grid },
  { href: "/rcil", label: "RCIL", icon: Icons.table, planned: true },
  { href: "/scil", label: "SCIL", icon: Icons.table, planned: true },
];
const adminNav: NavigationItem = { href: "/admin", label: "Admin", icon: Icons.users };
const trackerNav: NavigationItem = { href: "/tracker", label: "Tracker", icon: Icons.table };

type UserProfile = { displayName: string; username: string; role: "admin" | "user"; avatarUrl: string | null; hasPhoto: boolean };

/**
 * The profile is shared by every page. Keeping the last response in module
 * scope means a route change reuses it instead of waiting on `/api/profile`
 * again; the focus and profile-updated listeners still refresh it.
 */
const shellStore = clientStore("app-shell", () => ({
  profile: null as { value: UserProfile; at: number } | null,
  alerts: null as { scope: string; value: AppAlert[]; at: number } | null,
  lastAudit: null as { path: string; at: number } | null,
}));
const PROFILE_TTL_MS = 60_000;

/**
 * Alerts are shared across route changes too. The sidebar shell mounts again
 * for every module; without this cache the bell refetched four workspace
 * records on every switch and competed with the module's own loading.
 */
const ALERTS_TTL_MS = 30_000;
const ALERTS_FOCUS_TTL_MS = 15_000;

if (typeof window !== "undefined") {
  window.addEventListener("ramsport-session-cleared", () => {
    shellStore.profile = null;
    shellStore.alerts = null;
    shellStore.lastAudit = null;
  });
}

type AppShellProps = {
  children: React.ReactNode;
  title: string;
  documentName?: string;
  document?: DocumentContext | null;
  eyebrow?: string;
  actions?: React.ReactNode;
  /** Replaces "Files" as the first trail segment (for example Administration). */
  pathRoot?: { label: string; href?: string };
  /** Hides the page title band when the page renders its own heading. */
  hideHeader?: boolean;
};

export default function AppShell({ children, title, documentName, document, eyebrow, actions, pathRoot, hideHeader }: AppShellProps) {
  const pathname = stripBasePath(usePathname());
  const router = useRouter();
  const [session, setSession] = useState<AccountSession | null>(() => getCachedAccountSession());
  const [profile, setProfile] = useState<UserProfile | null>(() => shellStore.profile?.value ?? null);
  const [ready, setReady] = useState(() => Boolean(getCachedAccountSession()));
  const [navSearch, setNavSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppAlert[]>(() => shellStore.alerts?.value ?? []);
  const [readMessages, setReadMessages] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void getAccountSession().then(stored => {
      if (!active) return;
      if (!stored) { router.replace("/login"); return; }
      setSession(stored);
      setReady(true);
    });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    const match = window.document.cookie.split("; ").find(part => part.startsWith("ramsport-theme="));
    const isDark = match?.slice("ramsport-theme=".length) === "dark";
    window.document.documentElement.dataset.theme = isDark ? "dark" : "light";
    setDarkMode(isDark);
  }, []);

  /* Alerts are rebuilt from the saved workspace records, so the bell always
     describes the register and worksheets the engineer is looking at. */
  const modulesKey = (session?.modules ?? []).join(",");
  const alertsScopeKey = `${session?.role ?? ""}:${modulesKey}`;
  const refreshAlerts = useCallback((force = false) => {
    const cached = shellStore.alerts && shellStore.alerts.scope === alertsScopeKey ? shellStore.alerts : null;
    if (!force && cached && Date.now() - cached.at < ALERTS_TTL_MS) {
      setNotifications(cached.value);
      setReadMessages(current => current.filter(id => cached.value.some(item => item.id === id)));
      return () => undefined;
    }
    let active = true;
    void loadAlerts({ modules: session?.modules, isAdmin: session?.role === "admin" }).then(next => {
      shellStore.alerts = { scope: alertsScopeKey, value: next, at: Date.now() };
      if (!active) return;
      setNotifications(next);
      setReadMessages(current => current.filter(id => next.some(item => item.id === id)));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [alertsScopeKey, session?.modules, session?.role]);

  useEffect(() => {
    setReadMessages(readAlertReadIds());
  }, []);

  useEffect(() => {
    writeAlertReadIds(readMessages);
  }, [readMessages]);

  useEffect(() => {
    if (!ready) return;
    // Route changes mount this shell again; use the shared cache instead of
    // reloading alerts (and four workspace records) on every module switch.
    const cancel = refreshAlerts();
    const refresh = () => { refreshAlerts(true); };
    const onFocus = () => {
      if (!shellStore.alerts || Date.now() - shellStore.alerts.at >= ALERTS_FOCUS_TTL_MS) refreshAlerts(true);
    };
    const events = [REGISTER_UPDATED_EVENT, WEIBULL_UPDATED_EVENT, MIL217F_UPDATED_EVENT, FMECA_UPDATED_EVENT, LCC_PM_UPDATED_EVENT, LCC_CM_UPDATED_EVENT, SPARES_UPDATED_EVENT];
    events.forEach(name => window.addEventListener(name, refresh));
    window.addEventListener("focus", onFocus);
    return () => {
      cancel();
      events.forEach(name => window.removeEventListener(name, refresh));
      window.removeEventListener("focus", onFocus);
    };
  }, [ready, refreshAlerts]);

  function markAlertsRead(ids: string[]) {
    setReadMessages(current => {
      const next = Array.from(new Set([...current, ...ids]));
      return next.length === current.length ? current : next;
    });
  }

  function toggleDarkMode(nextDark: boolean) {
    window.document.documentElement.dataset.theme = nextDark ? "dark" : "light";
    // A first-party preference cookie (not browser storage) lets the server
    // render the correct theme on the next request without a flash.
    window.document.cookie = `ramsport-theme=${nextDark ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setDarkMode(nextDark);
  }

  const loadProfile = useCallback(async (signal?: AbortSignal, force = false) => {
    if (!force && shellStore.profile && Date.now() - shellStore.profile.at < PROFILE_TTL_MS) {
      setProfile(shellStore.profile.value);
      return;
    }
    try {
      const response = await fetch("/api/profile", { cache: "no-store", signal });
      if (!response.ok) return;
      const data = await response.json() as Partial<UserProfile>;
      if (!data.displayName) return;
      const next: UserProfile = {
        displayName: data.displayName,
        username: data.username || "",
        role: data.role === "admin" ? "admin" : "user",
        avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : null,
        hasPhoto: Boolean(data.hasPhoto),
      };
      shellStore.profile = { value: next, at: Date.now() };
      setProfile(next);
    } catch { /* menu falls back to the session username and initials */ }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    void loadProfile(controller.signal);
    // A focus event fires immediately after a successful sign-in in several
    // browsers. Do not start a second profile request while the first one is
    // still fresh; it made the first workspace page feel unnecessarily slow.
    const refresh = () => {
      if (!shellStore.profile || Date.now() - shellStore.profile.at >= PROFILE_TTL_MS) void loadProfile();
    };
    window.addEventListener("ramsport-profile-updated", refresh);
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.removeEventListener("ramsport-profile-updated", refresh); window.removeEventListener("focus", refresh); };
  }, [ready, loadProfile]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(value => !value); }
      if (event.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!ready) return;
    // Strict-mode development mounts run effects twice; one navigation should
    // still record one module.open audit entry (and one server write).
    const last = shellStore.lastAudit;
    if (last && last.path === pathname && Date.now() - last.at < 1_000) return;
    shellStore.lastAudit = { path: pathname, at: Date.now() };
    void fetch("/api/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "module.open", resource: pathname }) }).catch(() => undefined);
  }, [pathname, ready]);

  const user = profile?.displayName || session?.username || "RAMS User";
  const isAdmin = session?.role === "admin";
  const unreadAlertCount = notifications.filter(item => !readMessages.includes(item.id)).length;
  const navigation = useMemo(() => {
    const allowed = new Set(session?.modules ?? []);
    const visible = nav.filter(item => !item.href || item.href === "/dashboard" || item.href === "/data-register" || isAdmin || allowed.has(item.href.slice(1)));
    return isAdmin ? [adminNav, trackerNav, ...visible] : visible;
  }, [isAdmin, session?.modules]);
  const searchableItems = useMemo(() => navigation.filter((item): item is NavigationItem & { href: string } => Boolean(item.href)), [navigation]);
  const searchResults = useMemo(() => navSearch.trim() ? searchableItems.filter(item => item.label.toLowerCase().includes(navSearch.toLowerCase())).slice(0, 7) : [], [navSearch, searchableItems]);

  async function logout() {
    clearAccountSessionCache();
    shellStore.profile = null;
    shellStore.alerts = null;
    shellStore.lastAudit = null;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
  }

  if (!ready || !session) return <div className="app-loading-shell" role="status" aria-live="polite" aria-busy="true" aria-label="Loading RAMSport workspace">
    <aside aria-hidden="true"><Skeleton/><Skeleton/><Skeleton/><Skeleton/></aside>
    <main aria-hidden="true"><Skeleton/><div><Skeleton/><Skeleton/><Skeleton/></div></main>
    <div className="app-loading-status">
      <span className="app-loading-spinner" aria-hidden="true"/>
      <div>
        <strong>Loading RAMSport workspace</strong>
        <small>Restoring your session and projects</small>
        <span className="app-loading-progress" aria-hidden="true"><i/></span>
      </div>
    </div>
  </div>;

  const documentFolderSegments = document ? document.folder.split("/").filter(Boolean) : [];
  const documentLabel = document?.name || documentName || `Untitled ${title}`;

  // Top path crumbs: Files → project → folders → current document or module.
  type Crumb = { label: string; href?: string; title?: string };
  const crumbs: Crumb[] = pathRoot ? [{ label: pathRoot.label, href: pathRoot.href }] : [{ label: "Files", href: "/dashboard" }];
  if (document) {
    crumbs.push({ label: document.project, href: folderHref(document.project) });
    documentFolderSegments.forEach((segment, index) => {
      crumbs.push({ label: segment, href: folderHref([document.project, ...documentFolderSegments.slice(0, index + 1)].join("/")) });
    });
    crumbs.push({ label: document.name, title: document.path });
  } else if (!(title === "Files" && !documentName)) {
    crumbs.push({ label: title === "Reliability Block Diagram" ? "RBD" : title === "Fault Tree Analysis" ? "FTA" : title });
    if (documentName) crumbs.push({ label: documentName, title: documentLabel });
  }

  // Long paths collapse the middle segments into an overflow menu.
  const crumbNodes = crumbs.length > 5
    ? [{ kind: "item" as const, crumb: crumbs[0] }, { kind: "menu" as const, items: crumbs.slice(1, crumbs.length - 2) }, ...crumbs.slice(-2).map(crumb => ({ kind: "item" as const, crumb }))]
    : crumbs.map(crumb => ({ kind: "item" as const, crumb }));

  const pathCrumbs: React.ReactNode[] = [];
  crumbNodes.forEach((node, nodeIndex) => {
    if (nodeIndex > 0) pathCrumbs.push(<BreadcrumbSeparator key={`path-sep-${nodeIndex}`}/>);
    if (node.kind === "menu") {
      pathCrumbs.push(
        <BreadcrumbItem key="path-overflow">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Show ${node.items.length} earlier locations`}><BreadcrumbEllipsis/></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="account-menu breadcrumb-menu">
              {node.items.map(item => item.href
                ? <DropdownMenuItem key={item.label} asChild><Link href={item.href}>{item.label}</Link></DropdownMenuItem>
                : <DropdownMenuItem key={item.label}>{item.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        </BreadcrumbItem>,
      );
      return;
    }
    const isLast = nodeIndex === crumbNodes.length - 1;
    pathCrumbs.push(
      <BreadcrumbItem key={`path-crumb-${nodeIndex}`}>
        {isLast
          ? <BreadcrumbPage title={node.crumb.title}>{node.crumb.label}</BreadcrumbPage>
          : node.crumb.href
            ? <BreadcrumbLink asChild><Link href={node.crumb.href} title={node.crumb.title}>{node.crumb.label}</Link></BreadcrumbLink>
            : <BreadcrumbLink asChild><span className="document-untitled">{node.crumb.label}</span></BreadcrumbLink>}
      </BreadcrumbItem>,
    );
  });

  return <AppDialogProvider><div className={`app-layout${hideHeader ? " no-page-header" : ""}${navCollapsed ? " nav-collapsed" : ""}`}>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <aside className="sidebar">
      <div className="brand"><BrandLogo className="brand-logo-mark"/><div><strong>RAMSport</strong><span>Engineering Suite</span></div><button className="navigation-toggle" type="button" onClick={() => setNavCollapsed(value => !value)} aria-label={navCollapsed ? "Expand navigation" : "Compact navigation"} aria-expanded={!navCollapsed} title={navCollapsed ? "Expand navigation" : "Compact navigation"}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d={navCollapsed ? "m13 9 3 3-3 3" : "m17 9-3 3 3 3"}/></svg></button></div>
      <Link className="new-workspace-button" href="/dashboard" title="Open files"><Icons.grid/><span>Open files</span></Link>
      <button className="sidebar-search command-search" onClick={() => setSearchOpen(value => !value)} aria-expanded={searchOpen}><Icons.search/><span>Search files and tools</span><kbd>Ctrl K</kbd></button>
      {searchOpen && <section className="sidebar-command-panel" aria-label="Search files and tools">
        <label><Icons.search/><input autoFocus value={navSearch} onChange={event => setNavSearch(event.target.value)} placeholder="Type to search…"/></label>
        {navSearch.trim()
          ? searchResults.map(item => { const ResultIcon = item.icon; return <Link href={item.href} key={item.label} onClick={() => { setSearchOpen(false); setNavSearch(""); }}><ResultIcon/><span>{item.label}</span></Link>; })
          : <p>Start typing to find a tool or file.</p>}
        {navSearch.trim() && searchResults.length === 0 && <p>No matching tools or files.</p>}
      </section>}
      <div className="workspace-label">ENGINEERING WORKSPACE</div>
      <nav>{navigation.map(item => {
        const ItemIcon = item.icon;
        if (!item.href) return <span key={item.label} className="nav-item planned" aria-disabled="true" title="Module under development"><ItemIcon/><span>{item.label}</span><b>Soon</b></span>;
        const active = item.href === "/lcc" ? pathname.startsWith("/lcc") : pathname === item.href;
        return <Link key={item.label} href={item.href} className={`${active ? "nav-item active" : "nav-item"}`} title={item.planned ? "Module under development" : undefined}><ItemIcon/><span>{item.label}</span>{item.planned && <b>Soon</b>}{active && <i/>}</Link>;
      })}</nav>
      <div className="sidebar-spacer"/>
    </aside>
    <main className="main-area" id="main-content" tabIndex={-1}>
      <header className="topbar">
        <Breadcrumb className="document-path"><BreadcrumbList>{pathCrumbs}</BreadcrumbList></Breadcrumb>
        <div className="topbar-account">
          <DropdownMenu open={alertsOpen} onOpenChange={next => { setAlertsOpen(next); if (next) refreshAlerts(true); }}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="alert-trigger" aria-label={unreadAlertCount ? `Open alerts, ${unreadAlertCount} unread` : "Open alerts"}>
                <BellIcon className="size-4" />
                {unreadAlertCount > 0 && <span className="alert-dot" aria-hidden="true" />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="account-menu alerts-menu">
              <div className="alerts-heading"><div><strong>Alerts</strong>{unreadAlertCount > 0 ? <span>{unreadAlertCount} new</span> : <span className="alerts-caught-up">All caught up</span>}</div>{unreadAlertCount > 0 && <Button variant="ghost" size="icon-sm" onClick={() => markAlertsRead(notifications.map(item => item.id))} aria-label="Mark all alerts as read" title="Mark all as read"><CheckCheckIcon/></Button>}</div>
              {notifications.length
                ? <div className="alerts-list">{notifications.map(item => { const ItemIcon = item.icon; const unread = !readMessages.includes(item.id); return <button key={item.id} type="button" className={`alert-item${unread ? " unread" : ""}`} onClick={() => { markAlertsRead([item.id]); setAlertsOpen(false); router.push(item.href); }}><span className={`alert-icon alert-${item.tone}`}><ItemIcon/></span><span className="alert-copy"><strong>{item.message}</strong><small>{item.category}</small></span></button>; })}</div>
                : <p className="alerts-empty">Nothing needs attention right now.</p>}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu><DropdownMenuTrigger asChild><button className="account-trigger" aria-label="Open account menu"><Avatar name={user} src={profile?.avatarUrl}/></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="account-menu"><DropdownMenuGroup><DropdownMenuLabel><strong>{user}</strong><small>@{session.username}{isAdmin ? " — Administrator" : ""}</small></DropdownMenuLabel><DropdownMenuItem onSelect={() => router.push("/profile")}>Profile</DropdownMenuItem>{isAdmin && <DropdownMenuItem onSelect={() => router.push("/admin")}>User administration</DropdownMenuItem>}</DropdownMenuGroup><DropdownMenuSeparator/><div className="appearance-block"><span className="appearance-label">Appearance</span><div className="appearance-switch" role="group" aria-label="Colour theme"><button type="button" className="appearance-option" role="menuitemradio" aria-checked={!darkMode} aria-pressed={!darkMode} data-active={!darkMode} onClick={() => toggleDarkMode(false)} title="Use the light interface"><Icons.sun/><span>Light</span></button><button type="button" className="appearance-option" role="menuitemradio" aria-checked={darkMode} aria-pressed={darkMode} data-active={darkMode} onClick={() => toggleDarkMode(true)} title="Use the dark interface"><Icons.moon/><span>Dark</span></button></div></div><DropdownMenuSeparator/><DropdownMenuItem onSelect={logout}>Log out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </div>
      </header>
      {!hideHeader && <section className="page-header"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1></div><div className="page-kpis" id="page-kpis"/>{actions && <div className="page-actions">{actions}</div>}</section>}
      <div className="page-content">{children}</div>
    </main>
  </div></AppDialogProvider>;
}
