"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  File,
  FileChartLine,
  FileCode,
  FileJson,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Home,
  Info,
  LayoutGrid,
  Microchip,
  PanelRight,
  Pencil,
  Plus,
  RefreshCw,
  Rows3,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { Icons } from "@/lib/icons";
import { documentHref } from "@/lib/document-context";
import { formatBytes, formatModified } from "@/lib/format";
import { notifyError } from "@/lib/notify";
import { clientStore } from "@/lib/client-store";
import { isDiagramState, isFmecaDocument, isMil217fDocument, isWeibullDocument } from "@/data/workspace";
import type { FmecaDocument, Mil217fDocument } from "@/data/workspace";
import { DOCUMENT_KINDS, documentKindDef, type DocumentKind } from "@/lib/document-kinds";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAppDialog } from "@/components/ui/app-dialog";
import FileBrowser, { type BrowserView } from "./FileBrowser";
import DiagramPreview from "./DiagramPreview";
import { findEntry, flattenEntries, formatFileSize, isFolderEntry, parentPath, remapPath, TYPE_LABELS, type FileEntry } from "./file-types";

type StorageStats = { projects: number; files: number; bytes: number };
type FilesPayload = { entries: FileEntry[]; recent: FileEntry[]; stats: StorageStats };
type MutationResult = { ok?: boolean; relativePath?: string; error?: string };
type SortMode = "name" | "modified" | "type" | "size";
type Place = "browse" | "recent";
type FilePreviewState = { path: string; loading: boolean; data: unknown; size: number | null; error: string };
type EditingState = { path: string; originalName: string; value: string; selectBase: boolean };
type HistoryState = { stack: string[]; index: number };

const EMPTY_STATS: StorageStats = { projects: 0, files: 0, bytes: 0 };

type FilesStore = {
  cached: { value: FilesPayload; at: number } | null;
  pending: Promise<FilesPayload | null> | null;
  generation: number;
};
const filesStore = clientStore<FilesStore>("files", () => ({ cached: null, pending: null, generation: 0 }));
const FILES_CACHE_TTL_MS = 15_000;

if (typeof window !== "undefined") {
  window.addEventListener("ramsport-session-cleared", () => {
    filesStore.cached = null;
    filesStore.pending = null;
    filesStore.generation += 1;
  });
}

/** Preview pane sizing, matching a Windows Explorer-style reading pane. */
const PREVIEW_MIN = 260;
const PREVIEW_MAX = 560;
const PREVIEW_DEFAULT = 340;

function sortEntries(entries: FileEntry[], sort: SortMode) {
  return [...entries].sort((first, second) => {
    const firstFolder = isFolderEntry(first);
    const secondFolder = isFolderEntry(second);
    if (firstFolder !== secondFolder) return firstFolder ? -1 : 1;
    if (sort === "modified") return second.modified.localeCompare(first.modified);
    if (sort === "size") return (second.size ?? 0) - (first.size ?? 0);
    if (sort === "type") return (first.type + first.name).localeCompare(second.type + second.name, undefined, { sensitivity: "base" });
    return first.name.localeCompare(second.name, undefined, { sensitivity: "base", numeric: true });
  });
}

/** Explorer-style size labels live with the shared file types. */

/** Total bytes for one entry, summing a folder's descendants. */
function entryBytes(entry: FileEntry): number {
  if (isFolderEntry(entry)) return (entry.children ?? []).reduce((total, child) => total + entryBytes(child), 0);
  return typeof entry.size === "number" ? entry.size : 0;
}

function totalBytes(entries: FileEntry[]): number {
  return entries.reduce((total, entry) => total + entryBytes(entry), 0);
}

async function readPayload<T>(response: Response) {
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "The project files could not be updated.");
  return data;
}

function entryIcon(type: FileEntry["type"]) {
  if (type === "rbd") return <FileCode aria-hidden="true"/>;
  if (type === "fta") return <FileText aria-hidden="true"/>;
  if (type === "data") return <FileJson aria-hidden="true"/>;
  if (type === "weibull") return <FileChartLine aria-hidden="true"/>;
  if (type === "mil217f") return <Microchip aria-hidden="true"/>;
  if (type === "fmeca") return <FileSpreadsheet aria-hidden="true"/>;
  if (type === "lccpm" || type === "lcccm") return <FileChartLine aria-hidden="true"/>;
  if (type === "spares") return <FileSpreadsheet aria-hidden="true"/>;
  if (type === "project" || type === "folder") return <Folder aria-hidden="true"/>;
  return <File aria-hidden="true"/>;
}

function formatCell(value: unknown) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return Array.isArray(value) ? `${value.length} items` : "—";
  return String(value).slice(0, 48);
}

function previewTable(rows: unknown[]) {
  const objects = rows.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row));
  const keys = Object.keys(objects[0] ?? {}).slice(0, 4);
  if (!keys.length) return <p className="file-preview-note">This file has no readable records.</p>;
  const shown = objects.slice(0, 5);
  const hidden = objects.length - shown.length;
  return (
    <div className="file-preview-table-wrap">
      <table className="file-preview-table">
        <thead><tr>{keys.map(key => <th key={key} scope="col">{key}</th>)}</tr></thead>
        <tbody>{shown.map((row, rowIndex) => <tr key={`row-${rowIndex}`}>{keys.map(key => <td key={key}>{formatCell(row[key])}</td>)}</tr>)}</tbody>
      </table>
      {hidden > 0 && <p className="file-preview-note">+ {hidden} more record{hidden === 1 ? "" : "s"} — open the file to see everything.</p>}
    </div>
  );
}

function weibullPreview(points: { time: number; quantity: number; suspended: boolean }[]) {
  if (!points.length) return <p className="file-preview-note">No life data recorded yet. Open the file to add failure and suspension times.</p>;
  const shown = points.slice(0, 5);
  const hidden = points.length - shown.length;
  return (
    <div className="file-preview-table-wrap">
      <table className="file-preview-table">
        <thead><tr><th scope="col">Time</th><th scope="col">Qty</th><th scope="col">Status</th></tr></thead>
        <tbody>{shown.map((point, index) => (
          <tr key={`wbl-${index}`}>
            <td>{formatCell(point.time)}</td>
            <td>{formatCell(point.quantity)}</td>
            <td>{point.suspended ? "Suspended" : "Failure"}</td>
          </tr>
        ))}</tbody>
      </table>
      {hidden > 0 && <p className="file-preview-note">+ {hidden} more record{hidden === 1 ? "" : "s"} — open the file to see everything.</p>}
    </div>
  );
}

function mil217fPreview(document: Mil217fDocument) {
  const parts = document.parts;
  if (!parts.length) return <p className="file-preview-note">No parts recorded yet. Open the file to import the Data Register or add parts.</p>;
  const shown = parts.slice(0, 6);
  const hidden = parts.length - shown.length;
  return (
    <div className="file-preview-table-wrap">
      <table className="file-preview-table">
        <thead><tr><th scope="col">Ref</th><th scope="col">Model</th><th scope="col">Qty</th></tr></thead>
        <tbody>{shown.map((part, index) => (
          <tr key={`217f-${index}`}>
            <td>{formatCell(part.reference)}</td>
            <td>{formatCell(part.modelId)}</td>
            <td>{formatCell(part.quantity)}</td>
          </tr>
        ))}</tbody>
      </table>
      {hidden > 0 && <p className="file-preview-note">+ {hidden} more part{hidden === 1 ? "" : "s"} — open the file to see everything.</p>}
    </div>
  );
}

function fmecaPreview(document: FmecaDocument) {
  const items = document.items;
  if (!items.length) return <p className="file-preview-note">No items recorded yet. Open the file to import the Data Register or add items.</p>;
  const shown = items.slice(0, 6);
  const hidden = items.length - shown.length;
  return (
    <div className="file-preview-table-wrap">
      <table className="file-preview-table">
        <thead><tr><th scope="col">Reference</th><th scope="col">Item</th><th scope="col">Modes</th></tr></thead>
        <tbody>{shown.map((item, index) => (
          <tr key={`fmeca-${index}`}>
            <td>{formatCell(item.reference)}</td>
            <td>{formatCell(item.item)}</td>
            <td>{formatCell(item.modes.length)}</td>
          </tr>
        ))}</tbody>
      </table>
      {hidden > 0 && <p className="file-preview-note">+ {hidden} more item{hidden === 1 ? "" : "s"} — open the file to see everything.</p>}
    </div>
  );
}

function truncateJson(value: string, max = 1600) {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export default function FileManager() {
  const router = useRouter();
  const dialog = useAppDialog();
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [recent, setRecent] = useState<FileEntry[]>([]);
  const [stats, setStats] = useState<StorageStats>(EMPTY_STATS);
  const [history, setHistory] = useState<HistoryState>({ stack: [""], index: 0 });
  const [place, setPlace] = useState<Place>("browse");
  const [sort, setSort] = useState<SortMode>("name");
  const [query, setQuery] = useState("");
  const [selectedPath, setSelectedPath] = useState("");
  const [checkedPaths, setCheckedPaths] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [filePreview, setFilePreview] = useState<FilePreviewState>({ path: "", loading: false, data: null, size: null, error: "" });
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [view, setView] = useState<BrowserView>("details");
  const [previewOpen, setPreviewOpen] = useState(false);
  // Preview and details are two views of the same right-hand pane, so only one
  // can be open at a time — matching Windows 11 Explorer.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [previewWidth, setPreviewWidth] = useState(340);
  const [resizing, setResizing] = useState(false);
  const editingRef = useRef<EditingState | null>(null);
  const commitLock = useRef(false);
  const folderParamApplied = useRef(false);
  const shellRef = useRef<HTMLElement | null>(null);
  const shortcutRef = useRef<{ createFolder: () => void }>({ createFolder: () => {} });
  // Only raise one toast per file; re-listing the folder must not repeat it.
  const previewErrorPath = useRef("");

  const currentFolder = history.stack[history.index] ?? "";

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  const resetView = useCallback(() => {
    setPlace("browse");
    setQuery("");
    setSelectedPath("");
    setEditing(null);
  }, []);

  /** Right-hand pane: preview and details are mutually exclusive. */
  const togglePreviewPane = useCallback(() => {
    setPreviewOpen(open => {
      if (!open) setDetailsOpen(false);
      return !open;
    });
  }, []);
  const toggleDetailsPane = useCallback(() => {
    setDetailsOpen(open => {
      if (!open) setPreviewOpen(false);
      return !open;
    });
  }, []);
  const closeRightPane = useCallback(() => {
    setPreviewOpen(false);
    setDetailsOpen(false);
  }, []);

  /** Open a folder, keeping an Explorer-like back/forward history. */
  const navigate = useCallback((path: string, options?: { replace?: boolean }) => {
    setHistory(previous => {
      if (previous.stack[previous.index] === path) return previous;
      if (options?.replace) {
        const stack = [...previous.stack];
        stack[previous.index] = path;
        return { stack, index: previous.index };
      }
      const stack = [...previous.stack.slice(0, previous.index + 1), path];
      return { stack, index: stack.length - 1 };
    });
    resetView();
  }, [resetView]);

  const goBack = useCallback(() => {
    setHistory(previous => previous.index > 0 ? { ...previous, index: previous.index - 1 } : previous);
    resetView();
  }, [resetView]);

  const goForward = useCallback(() => {
    setHistory(previous => previous.index < previous.stack.length - 1 ? { ...previous, index: previous.index + 1 } : previous);
    resetView();
  }, [resetView]);

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    const cached = filesStore.cached;
    if (!force && cached && Date.now() - cached.at < FILES_CACHE_TTL_MS) {
      setEntries(cached.value.entries);
      setRecent(cached.value.recent);
      setStats(cached.value.stats);
      setLoading(false);
      return;
    }
    if (force) filesStore.generation += 1;
    const generation = filesStore.generation;
    setLoading(true);
    try {
      let request = !force ? filesStore.pending : null;
      if (!request) {
        request = (async () => {
          const response = await apiFetch("/api/files", { cache: "no-store" });
          if (response.status === 401 || response.status === 403) {
            router.replace("/login");
            return null;
          }
          const data = await readPayload<Partial<FilesPayload>>(response);
          const payload: FilesPayload = {
            entries: Array.isArray(data.entries) ? data.entries : [],
            recent: Array.isArray(data.recent) ? data.recent : [],
            stats: data.stats ?? EMPTY_STATS,
          };
          if (filesStore.generation === generation) filesStore.cached = { value: payload, at: Date.now() };
          return payload;
        })();
        filesStore.pending = request;
        const clearPending = () => { if (filesStore.pending === request) filesStore.pending = null; };
        void request.then(clearPending, clearPending);
      }
      const data = await request;
      if (!data || signal?.aborted || filesStore.generation !== generation) return;
      setEntries(data.entries);
      setRecent(data.recent);
      setStats(data.stats);
    } catch (reason) {
      if (signal?.aborted || filesStore.generation !== generation) return;
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      notifyError(
        reason instanceof Error ? reason.message : "The project files could not be opened.",
        "Refresh the page or try again.",
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Explorer-style shortcuts: F5 refreshes, Alt+P toggles the preview pane,
  // Alt+I toggles the details pane and Ctrl+Shift+N creates a folder.
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "F5") {
        event.preventDefault();
        void load(undefined, true);
        return;
      }
      if (event.altKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        setPreviewOpen(open => !open);
        setDetailsOpen(false);
        return;
      }
      if (event.altKey && event.key.toLowerCase() === "i") {
        event.preventDefault();
        setDetailsOpen(open => !open);
        setPreviewOpen(false);
        return;
      }
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        shortcutRef.current.createFolder();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [load]);

  // Deep link: /files?folder=Project/Sub opens that folder once the tree loads.
  useEffect(() => {
    if (loading || folderParamApplied.current) return;
    folderParamApplied.current = true;
    const folder = new URLSearchParams(window.location.search).get("folder");
    if (!folder) return;
    const path = folder.split("/").filter(Boolean).join("/");
    if (path && findEntry(entries, path)) navigate(path, { replace: true });
  }, [entries, loading, navigate]);

  // The open folder can disappear after a delete or rename; fall back to root.
  useEffect(() => {
    if (loading || !currentFolder) return;
    if (!findEntry(entries, currentFolder)) navigate("", { replace: true });
  }, [currentFolder, entries, loading, navigate]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const searchTerm = query.trim();
  const searching = Boolean(searchTerm);
  const projects = useMemo(() => entries.filter(entry => entry.type === "project"), [entries]);
  const currentEntry = useMemo(() => currentFolder ? findEntry(entries, currentFolder) : null, [currentFolder, entries]);
  const children = useMemo(() => currentEntry ? currentEntry.children ?? [] : entries, [currentEntry, entries]);
  const sortedChildren = useMemo(() => sortEntries(children, sort), [children, sort]);
  const sortedRecent = useMemo(() => sortEntries(recent, sort), [recent, sort]);
  const searchResults = useMemo(() => {
    if (!searching) return [];
    const needle = searchTerm.toLowerCase();
    return sortEntries(
      flattenEntries(entries).filter(entry => `${entry.name} ${entry.path}`.toLowerCase().includes(needle)),
      sort,
    );
  }, [entries, searching, searchTerm, sort]);
  const displayEntries = searching ? searchResults : place === "recent" ? sortedRecent : sortedChildren;
  const showPath = searching || place === "recent";
  const selectedEntry = useMemo(() => selectedPath ? findEntry(entries, selectedPath) : null, [entries, selectedPath]);
  const checkedSet = useMemo(() => new Set(checkedPaths), [checkedPaths]);
  // Size is shown only where the location is meaningful: Home and a project's
  // main folder. It reflects the selected item when there is one.
  const currentDepth = currentFolder.split("/").filter(Boolean).length;
  const sizeSummaryVisible = !searching && place === "browse" && currentDepth <= 1;
  const sizeSummaryBytes = selectedEntry
    ? entryBytes(selectedEntry)
    : currentEntry
      ? entryBytes(currentEntry)
      : totalBytes(entries);
  const sizeSummaryNote = selectedEntry
    ? `${isFolderEntry(selectedEntry) ? "Folder" : "File"} selected`
    : currentEntry
      ? "This project"
      : `${stats.files} app file${stats.files === 1 ? "" : "s"}`;
  const allChecked = displayEntries.length > 0 && displayEntries.every(entry => checkedSet.has(entry.path));
  const someChecked = checkedPaths.length > 0 && !allChecked;

  useEffect(() => {
    setCheckedPaths(previous => previous.filter(path => Boolean(findEntry(entries, path))));
  }, [entries]);

  function toggleChecked(path: string) {
    setCheckedPaths(previous => previous.includes(path) ? previous.filter(value => value !== path) : [...previous, path]);
  }

  function toggleAllChecked() {
    setCheckedPaths(previous => {
      const visible = displayEntries.map(entry => entry.path);
      const everyChecked = visible.length > 0 && visible.every(path => previous.includes(path));
      return everyChecked ? previous.filter(path => !visible.includes(path)) : [...new Set([...previous, ...visible])];
    });
  }
  const selectedFilePath = selectedEntry && !isFolderEntry(selectedEntry) ? selectedEntry.path : "";
  const breadcrumb = currentFolder.split("/").filter(Boolean);
  const folderCount = children.filter(isFolderEntry).length;
  const fileCount = children.length - folderCount;
  const canGoBack = history.index > 0;
  const canGoForward = history.index < history.stack.length - 1;

  useEffect(() => {
    if (!selectedFilePath) return;
    const controller = new AbortController();
    let active = true;
    setFilePreview({ path: selectedFilePath, loading: true, data: null, size: null, error: "" });
    void (async () => {
      try {
        const response = await apiFetch(`/api/files/content?path=${encodeURIComponent(selectedFilePath)}`, { cache: "no-store", signal: controller.signal });
        const payload = await response.json() as { data?: unknown; size?: number; error?: string };
        if (!response.ok) throw new Error(payload.error || "This file could not be previewed.");
        if (active) {
          previewErrorPath.current = "";
          setFilePreview({ path: selectedFilePath, loading: false, data: payload.data ?? null, size: typeof payload.size === "number" ? payload.size : null, error: "" });
        }
      } catch (reason) {
        if (active && !(reason instanceof DOMException && reason.name === "AbortError")) {
          // Operational failure: report it as a toast, then leave the pane in a
          // neutral state instead of printing the error inside the preview.
          setFilePreview({ path: selectedFilePath, loading: false, data: null, size: null, error: "" });
          if (previewErrorPath.current !== selectedFilePath) {
            previewErrorPath.current = selectedFilePath;
            notifyError("This file could not be previewed.", reason instanceof Error ? reason.message : "The server did not return the file.");
          }
        }
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [selectedFilePath, entries]);

  async function mutate(request: () => Promise<Response>, message: string) {
    setBusy(true);
    try {
      const result = await readPayload<MutationResult>(await request());
      setNotice(message);
      await load(undefined, true);
      return result;
    } catch (reason) {
      notifyError(
        reason instanceof Error ? reason.message : "The project files could not be updated.",
        "Nothing was changed. Try again.",
      );
      return null;
    } finally {
      setBusy(false);
    }
  }

  function siblingsOf(parent: string): FileEntry[] {
    if (!parent) return entries;
    return findEntry(entries, parent)?.children ?? [];
  }

  function uniqueName(parent: string, base: string, extension = "") {
    const taken = new Set(siblingsOf(parent).map(entry => entry.name.toLocaleLowerCase()));
    let candidate = `${base}${extension}`;
    for (let index = 2; taken.has(candidate.toLocaleLowerCase()); index += 1) {
      candidate = `${base} (${index})${extension}`;
    }
    return candidate;
  }

  function beginEditing(path: string, originalName: string, selectBase: boolean) {
    const next: EditingState = { path, originalName, value: originalName, selectBase };
    editingRef.current = next;
    setEditing(next);
  }

  function updateEditingValue(value: string) {
    setEditing(previous => {
      if (!previous) return previous;
      const next = { ...previous, value };
      editingRef.current = next;
      return next;
    });
  }

  function cancelEditing() {
    setEditing(null);
  }

  /**
   * Explorer-style creation: the entry is created with a unique default name
   * ("New folder", "New RBD (2)", ?) and its name becomes an inline text field
   * in the browser. No modal is shown.
   */
  async function createProjectInline() {
    const name = uniqueName("", "New project");
    const result = await mutate(
      () => apiFetch("/api/files", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create-project", name }) }),
      `${name} created.`,
    );
    if (!result?.relativePath) return;
    navigate("");
    setSelectedPath(result.relativePath);
    beginEditing(result.relativePath, name, false);
  }

  async function createFolderInline(parent = currentFolder) {
    if (!parent) {
      notifyError("Open a project or folder first.", "Then create a folder inside it.");
      return;
    }
    const name = uniqueName(parent, "New folder");
    const result = await mutate(
      () => apiFetch("/api/files", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create-folder", parent, name }) }),
      `${name} created.`,
    );
    if (!result?.relativePath) return;
    if (parent !== currentFolder) navigate(parent);
    setSelectedPath(result.relativePath);
    beginEditing(result.relativePath, name, false);
  }

  async function createDocumentInline(kind: DocumentKind, parent = currentFolder) {
    if (!parent) {
      notifyError("Open a project or folder first.", "Then create a document inside it.");
      return;
    }
    const definition = documentKindDef(kind);
    const base = `New ${definition.shortLabel}`;
    const fileName = uniqueName(parent, base, definition.extension);
    const result = await mutate(
      () => apiFetch("/api/files", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create-document", parent, name: fileName, kind }) }),
      `${fileName} created.`,
    );
    if (!result?.relativePath) return;
    if (parent !== currentFolder) navigate(parent);
    setSelectedPath(result.relativePath);
    beginEditing(result.relativePath, fileName, true);
  }

  function beginRename(entry: FileEntry) {
    const parent = parentPath(entry.path);
    if (searching || place !== "browse" || parent !== currentFolder) navigate(parent);
    setSelectedPath(entry.path);
    beginEditing(entry.path, entry.name, !isFolderEntry(entry));
  }

  function beginRenameCurrentFolder() {
    if (!currentEntry) return;
    const target = currentEntry;
    navigate(parentPath(target.path));
    setSelectedPath(target.path);
    beginEditing(target.path, target.name, false);
  }

  async function commitEditing(rawValue: string) {
    const current = editingRef.current;
    if (!current || commitLock.current) return;
    const name = rawValue.trim();
    if (!name || name === current.originalName) {
      setEditing(null);
      return;
    }
    commitLock.current = true;
    setBusy(true);
    try {
      const response = await apiFetch("/api/files", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: current.path, name }),
      });
      const result = await readPayload<MutationResult>(response);
      const nextPath = result.relativePath || current.path;
      setEditing(null);
      setNotice(`${current.originalName} renamed to ${name}.`);
      await load(undefined, true);
      setHistory(previous => ({
        ...previous,
        stack: previous.stack.map(value => remapPath(value, current.path, nextPath)),
      }));
      setSelectedPath(value => remapPath(value, current.path, nextPath));
    } catch (reason) {
      // Keep the field open so a duplicate or invalid name can be corrected.
      notifyError(
        reason instanceof Error ? reason.message : "That name could not be saved.",
        "Choose a different name and try again.",
      );
    } finally {
      commitLock.current = false;
      setBusy(false);
    }
  }

  async function removeEntry(entry: FileEntry) {
    const message = isFolderEntry(entry)
      ? `${entry.name} and everything inside it will be permanently removed. This cannot be undone.`
      : `${entry.name} will be permanently removed. This cannot be undone.`;
    const confirmed = await dialog.confirm({
      title: `Delete ${entry.name}`,
      message,
      confirmLabel: isFolderEntry(entry) ? "Delete folder" : "Delete file",
      tone: "danger",
    });
    if (!confirmed) return;
    const result = await mutate(
      () => apiFetch(`/api/files?path=${encodeURIComponent(entry.path)}`, { method: "DELETE" }),
      `${entry.name} deleted.`,
    );
    if (!result) return;
    const insideDeleted = currentFolder === entry.path || currentFolder.startsWith(`${entry.path}/`);
    const nextFolder = parentPath(entry.path);
    setHistory(previous => ({
      ...previous,
      stack: previous.stack.map(value => (value === entry.path || value.startsWith(`${entry.path}/`)) ? nextFolder : value),
    }));
    if (insideDeleted) navigate(nextFolder, { replace: true });
    setSelectedPath(value => (value === entry.path || value.startsWith(`${entry.path}/`)) ? "" : value);
  }

  function activateEntry(entry: FileEntry) {
    if (isFolderEntry(entry)) {
      navigate(entry.path);
      return;
    }
    const href = documentHref(entry.path);
    if (!href) {
      notifyError("This file type cannot be opened in a RAMSport workbench.", "Open a supported document instead.");
      return;
    }
    router.push(href);
  }

  function selectEntry(entry: FileEntry) {
    setSelectedPath(entry.path);
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 760px)").matches) return;
    window.requestAnimationFrame(() => {
      document.querySelector(".file-preview")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  function goUp() {
    if (!currentFolder) return;
    navigate(parentPath(currentFolder));
  }

  function jumpTo(path: string) {
    navigate(path);
  }

  function renameSelected() {
    if (selectedEntry) {
      beginRename(selectedEntry);
      return;
    }
    if (currentEntry) beginRenameCurrentFolder();
  }

  function deleteSelected() {
    if (selectedEntry) {
      void removeEntry(selectedEntry);
      return;
    }
    if (currentEntry) void removeEntry(currentEntry);
  }

  async function copyPath() {
    const target = selectedEntry?.path || currentFolder;
    if (!target) {
      notifyError("There is no path to copy yet.", "Open a project or select a file first.");
      return;
    }
    try {
      await navigator.clipboard.writeText(target);
      setNotice("Path copied to the clipboard.");
    } catch {
      notifyError("The path could not be copied.", "Your browser blocked clipboard access.");
    }
  }

  async function shareSelected() {
    const target = selectedEntry ?? currentEntry;
    if (!target) {
      notifyError("There is nothing to share yet.", "Select a file or open a folder first.");
      return;
    }
    // A file cannot be opened as a folder, so share its containing folder.
    const shareTarget = isFolderEntry(target)
      ? target.path
      : target.path.includes("/")
        ? target.path.slice(0, target.path.lastIndexOf("/"))
        : "";
    const link = `${window.location.origin}/dashboard?folder=${encodeURIComponent(shareTarget)}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Share link copied to the clipboard.");
    } catch {
      notifyError("The share link could not be copied.", "Your browser blocked clipboard access.");
    }
  }

  // Keep the Ctrl+Shift+N shortcut bound to the folder that is open now.
  shortcutRef.current.createFolder = () => void createFolderInline();

  /** Drag the divider to resize the preview pane, as in Windows Explorer. */
  function startPreviewResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const shell = shellRef.current;
    if (!shell) return;
    event.preventDefault();
    const right = shell.getBoundingClientRect().right;
    setResizing(true);
    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (moveEvent: PointerEvent) => {
      const next = right - moveEvent.clientX;
      setPreviewWidth(Math.round(Math.min(PREVIEW_MAX, Math.max(PREVIEW_MIN, next))));
    };
    const stop = () => {
      setResizing(false);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function resizePreviewByKeyboard(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setPreviewWidth(width => Math.min(PREVIEW_MAX, width + 24));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setPreviewWidth(width => Math.max(PREVIEW_MIN, width - 24));
    } else if (event.key === "Home") {
      event.preventDefault();
      setPreviewWidth(PREVIEW_MIN);
    } else if (event.key === "End") {
      event.preventDefault();
      setPreviewWidth(PREVIEW_MAX);
    }
  }

  const subtitle = searching
    ? `${displayEntries.length} item${displayEntries.length === 1 ? "" : "s"} matching “${searchTerm}”`
    : place === "recent"
      ? `${displayEntries.length} recently opened document${displayEntries.length === 1 ? "" : "s"}`
      : currentEntry
        ? `${folderCount} folder${folderCount === 1 ? "" : "s"} — ${fileCount} file${fileCount === 1 ? "" : "s"} in this folder`
        : projects.length ? `${projects.length} project${projects.length === 1 ? "" : "s"}` : "Create a project to begin";

  // --- Right-hand preview pane ------------------------------------------------
  const previewEntry = selectedEntry;
  const overviewEntry = previewEntry && isFolderEntry(previewEntry) ? previewEntry : !previewEntry ? currentEntry : null;
  const overviewChildren = overviewEntry ? overviewEntry.children ?? [] : entries;
  const previewChildren = overviewChildren;
  const diagram = previewEntry && (previewEntry.type === "rbd" || previewEntry.type === "fta")
    && filePreview.path === previewEntry.path && isDiagramState(filePreview.data)
    ? { kind: previewEntry.type, state: filePreview.data }
    : null;

  const previewContent = !previewEntry || isFolderEntry(previewEntry) ? null
    : filePreview.path !== previewEntry.path || filePreview.loading
      ? <p className="file-preview-note">Loading preview.</p>
      : diagram
          ? <>
              {diagram.state.nodes.length > 0 && <p className="file-preview-note">Read-only preview — {diagram.state.nodes.length} block{diagram.state.nodes.length === 1 ? "" : "s"} — {diagram.state.edges.length} connection{diagram.state.edges.length === 1 ? "" : "s"}</p>}
              <DiagramPreview kind={diagram.kind} state={diagram.state}/>
            </>
          : previewEntry.type === "weibull" && filePreview.path === previewEntry.path && isWeibullDocument(filePreview.data)
            ? <>
                <p className="file-preview-note">
                  
                  Weibull life-data document — {filePreview.data.points.length} record{filePreview.data.points.length === 1 ? "" : "s"} — {filePreview.data.options.method.toUpperCase()} — {filePreview.data.options.regression === "y-on-x" ? "Y on X" : "X on Y"}{filePreview.data.options.threeParameter ? " — 3-parameter" : ""}
                </p>
                {weibullPreview(filePreview.data.points)}
              </>
          : previewEntry.type === "mil217f" && filePreview.path === previewEntry.path && isMil217fDocument(filePreview.data)
            ? <>
                <p className="file-preview-note">
                  
                  MIL-HDBK-217F prediction — {filePreview.data.parts.length} part{filePreview.data.parts.length === 1 ? "" : "s"} — {filePreview.data.options.method === "count" ? "Parts count" : "Parts stress"} — {filePreview.data.options.environment}
                </p>
                {mil217fPreview(filePreview.data)}
              </>
          : previewEntry.type === "fmeca" && filePreview.path === previewEntry.path && isFmecaDocument(filePreview.data)
            ? <>
                <p className="file-preview-note">
                  MIL-STD-1629A {filePreview.data.mode === "fmeca" ? "FMECA" : "FMEA"}  worksheet — {filePreview.data.items.length} item{filePreview.data.items.length === 1 ? "" : "s"}
                </p>
                {fmecaPreview(filePreview.data)}
              </>
          : Array.isArray(filePreview.data)
            ? <>
                <p className="file-preview-note">{filePreview.data.length} record{filePreview.data.length === 1 ? "" : "s"} in this file.</p>
                {previewTable(filePreview.data)}
              </>
            : filePreview.data !== null && typeof filePreview.data === "object"
              ? <pre className="file-preview-pre">{truncateJson(JSON.stringify(filePreview.data, null, 2))}</pre>
              : <p className="file-preview-note">No preview is available for this file.</p>;

  const overviewNode = <>
    <header className="file-preview-head">
      <span className={`file-preview-icon ${overviewEntry?.type ?? "project"}`}>{overviewEntry ? entryIcon(overviewEntry.type) : <Icons.grid aria-hidden="true"/>}</span>
      <div className="file-preview-title">
        <h3>{overviewEntry?.name ?? "All files"}</h3>
        <p>{overviewEntry ? TYPE_LABELS[overviewEntry.type] : "Project files"}</p>
      </div>
    </header>
    <div className="file-preview-body">
      {overviewEntry && <div className="file-preview-meta"><span>Modified <b>{formatModified(overviewEntry.modified)}</b></span></div>}
      {previewChildren.length ? <>
        <p className="file-preview-note">{overviewEntry ? "Folder contents" : "Projects"}</p>
        <div className="file-preview-list">
          {previewChildren.slice(0, 14).map(child => <button key={child.path} type="button" onClick={() => isFolderEntry(child) ? jumpTo(child.path) : selectEntry(child)} title={child.path}>
            <span className={`file-preview-icon ${child.type}`}>{entryIcon(child.type)}</span>
            <span className="file-preview-name">{child.name}</span>
            <small>{isFolderEntry(child) ? "Folder" : TYPE_LABELS[child.type]}</small>
          </button>)}
        </div>
        {previewChildren.length > 14 && <p className="file-preview-note">+ {previewChildren.length - 14} more item{previewChildren.length - 14 === 1 ? "" : "s"} in the browser.</p>}
      </> : <p className="file-preview-note">{overviewEntry ? "Empty." : "Empty. Create a project to begin."}</p>}
    </div>
  </>;

  const previewNode = previewEntry && !isFolderEntry(previewEntry) ? <>
    <header className="file-preview-head">
      <span className={`file-preview-icon ${previewEntry.type}`}>{entryIcon(previewEntry.type)}</span>
      <div className="file-preview-title">
        <h3>{previewEntry.name}</h3>
        <p>{TYPE_LABELS[previewEntry.type]}</p>
      </div>
    </header>
    <div className="file-preview-body">
      <div className="file-preview-meta">
        <span>Type <b>{TYPE_LABELS[previewEntry.type]}</b></span>
        <span>Modified <b>{formatModified(previewEntry.modified)}</b></span>
      </div>
      {previewContent}
    </div>
  </> : overviewNode;

  // --- Right-hand details pane ------------------------------------------------
  const detailsEntry = selectedEntry ?? (currentEntry || null);
  const detailsNode = <>
    <header className="file-preview-head">
      <span className={`file-preview-icon ${detailsEntry?.type ?? "project"}`}>{detailsEntry ? entryIcon(detailsEntry.type) : <Icons.grid aria-hidden="true"/>}</span>
      <div className="file-preview-title">
        <h3>{detailsEntry?.name ?? "All files"}</h3>
        <p>{detailsEntry ? TYPE_LABELS[detailsEntry.type] : "Project files"}</p>
      </div>
    </header>
    <div className="file-preview-body">
      <dl className="fb-detail-list">
        <div><dt>Type</dt><dd>{detailsEntry ? TYPE_LABELS[detailsEntry.type] : "Workspace"}</dd></div>
        <div><dt>Location</dt><dd>{detailsEntry ? parentPath(detailsEntry.path) || "Home" : "Home"}</dd></div>
        {detailsEntry && isFolderEntry(detailsEntry)
          ? <div><dt>Contains</dt><dd>{detailsEntry.children?.length ?? 0} item{(detailsEntry.children?.length ?? 0) === 1 ? "" : "s"}</dd></div>
          : detailsEntry?.size != null ? <div><dt>Size</dt><dd>{formatFileSize(detailsEntry)}</dd></div> : null}
        {detailsEntry?.created ? <div><dt>Created</dt><dd>{formatModified(detailsEntry.created)}</dd></div> : null}
        <div><dt>Modified</dt><dd>{formatModified(detailsEntry?.modified)}</dd></div>
      </dl>
      <p className="fb-detail-path" title={detailsEntry?.path || "Home"}>{detailsEntry?.path || "Home"}</p>
      <div className="fb-detail-actions">
        <Button variant="outline" onClick={() => { if (detailsEntry) activateEntry(detailsEntry); }} disabled={!detailsEntry}>Open</Button>
      </div>
    </div>
  </>;

  function emptyState() {
    if (loading) {
      return <div className="fb-loading" aria-label="Opening project files">
        {Array.from({ length: 6 }, (_, index) => <span key={index} className="fb-skeleton"/>)}
      </div>;
    }
    if (searching) {
      return <div className="fb-empty">
        <span className="fb-empty-icon"><Icons.search aria-hidden="true"/></span>
        <h3>No matches for “{searchTerm}”</h3>
        <p>Search covers every project, folder and document name.</p>
        <div className="fb-empty-actions"><Button variant="outline" onClick={() => setQuery("")}>Clear search</Button></div>
      </div>;
    }
    if (place === "recent") {
      return <div className="fb-empty">
        <span className="fb-empty-icon"><Icons.clock aria-hidden="true"/></span>
        <h3>Empty</h3>
        <p>No recently opened files.</p>
      </div>;
    }
    if (!currentFolder) {
      return <div className="fb-empty fb-empty-welcome">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><Icons.folder aria-hidden="true"/></EmptyMedia>
            <EmptyTitle>Empty</EmptyTitle>
            <EmptyDescription>Create a project to hold your Data Register, diagrams, analyses and worksheets.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => void createProjectInline()}>Create project</Button>
          </EmptyContent>
        </Empty>
      </div>;
    }
    return <div className="fb-empty">
      <span className="fb-empty-icon"><FolderOpen aria-hidden="true"/></span>
      <h3>Empty</h3>
      <p>Nothing is in this location yet. Add a subfolder or create a document here.</p>
      <div className="fb-empty-actions">
        <Button onClick={() => void createFolderInline()}><Icons.plus/><span>New folder</span></Button>
        <Button variant="outline" onClick={() => void createDocumentInline("data")}><Icons.file/><span>New document</span></Button>
      </div>
    </div>;
  }

  return <main
    ref={shellRef}
    className={`file-manager fb-shell fb-explorer${previewOpen || detailsOpen ? "" : " fb-preview-hidden"}${resizing ? " fb-resizing" : ""}`}
    style={{ "--fb-preview-width": `${previewWidth}px` } as CSSProperties}
    aria-label="RAMSport file manager"
  >
    <header className="file-manager-toolbar fb-toolbar">
      <div className="fb-navigation-row">
        <div className="file-nav fb-nav">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={goBack} aria-label="Back" disabled={!canGoBack || busy}><ArrowLeft/></Button>
            </TooltipTrigger>
            <TooltipContent>Back</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={goForward} aria-label="Forward" disabled={!canGoForward || busy}><ArrowRight/></Button>
            </TooltipTrigger>
            <TooltipContent>Forward</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={goUp} aria-label="Up one level" disabled={!currentFolder || busy}><ArrowUp/></Button>
            </TooltipTrigger>
            <TooltipContent>Up one level</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" onClick={() => void load(undefined, true)} aria-label="Refresh files" disabled={busy || loading}><RefreshCw/></Button>
            </TooltipTrigger>
            <TooltipContent>Refresh (F5)</TooltipContent>
          </Tooltip>
        </div>
        <nav className="file-breadcrumb fb-address" aria-label="Folder path">
          <button type="button" className="fb-crumb fb-crumb-home" onClick={() => navigate("")} title="Home"><Icons.grid aria-hidden="true"/><span>Home</span></button>
          {breadcrumb.map((segment, index) => {
            const path = breadcrumb.slice(0, index + 1).join("/");
            const last = index === breadcrumb.length - 1;
            return <span className="fb-crumb-wrap" key={path}>
              <Icons.chevron className="fb-crumb-sep" aria-hidden="true"/>
              {last
                ? <b className="fb-crumb-current" title={path}>{segment}</b>
                : <button type="button" className="fb-crumb" onClick={() => navigate(path)} title={path}>{segment}</button>}
            </span>;
          })}
          {searching && <span className="fb-crumb-wrap"><Icons.chevron className="fb-crumb-sep" aria-hidden="true"/><b className="fb-crumb-current">Search results</b></span>}
          {place === "recent" && !searching && <span className="fb-crumb-wrap"><Icons.chevron className="fb-crumb-sep" aria-hidden="true"/><b className="fb-crumb-current">Recent</b></span>}
        </nav>
        <label className="file-manager-search"><Icons.search aria-hidden="true"/><input
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === "Escape") setQuery(""); }}
          placeholder="Search"
          aria-label="Search files"
        /></label>
      </div>

      <div className="file-manager-actions fb-actions fb-commandbar">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="fb-cmd fb-cmd-new" variant="ghost" disabled={busy} aria-label="New">
              <Plus/><span>New</span><ChevronDown className="fb-cmd-chevron"/>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="fb-menu">
            <DropdownMenuLabel>Create</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => void createProjectInline()}><FolderPlus/><span>Project</span></DropdownMenuItem>
            <DropdownMenuItem disabled={!currentFolder} onSelect={() => void createFolderInline()}><Folder/><span>Folder</span></DropdownMenuItem>
            <DropdownMenuSeparator/>
            <DropdownMenuLabel>New document</DropdownMenuLabel>
            {DOCUMENT_KINDS.map(definition => <DropdownMenuItem key={definition.kind} disabled={!currentFolder} onSelect={() => void createDocumentInline(definition.kind)}>
              <span className={`file-new-menu-icon ${definition.kind}`}>{entryIcon(definition.kind)}</span>
              <span className="file-new-menu-text"><b>{definition.label}</b><small>{definition.description}</small></span>
            </DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="fb-command-sep" aria-hidden="true"/>
        <Button className="fb-cmd" variant="ghost" onClick={renameSelected} disabled={busy || (!selectedEntry && !currentEntry)} aria-label="Rename"><Pencil/><span>Rename</span></Button>
        <Button className="fb-cmd" variant="ghost" onClick={() => void shareSelected()} disabled={busy || (!selectedEntry && !currentEntry)} aria-label="Share"><Share2/><span>Share</span></Button>
        <Button className="fb-cmd" variant="ghost" onClick={deleteSelected} disabled={busy || (!selectedEntry && !currentEntry)} aria-label="Delete"><Trash2/><span>Delete</span></Button>
        <span className="fb-command-sep" aria-hidden="true"/>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="fb-cmd" variant="ghost" aria-label="Sort"><ArrowUpDown/><span>Sort</span><ChevronDown className="fb-cmd-chevron"/></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="fb-menu">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            {([["name", "Name"], ["modified", "Date modified"], ["type", "Type"], ["size", "Size"]] as const).map(([value, label]) =>
              <DropdownMenuItem key={value} onSelect={() => setSort(value)}>
                <Check className={sort === value ? "fb-menu-check" : "fb-menu-check fb-menu-check-hidden"}/><span>{label}</span>
              </DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="fb-cmd" variant="ghost" aria-label="View"><Rows3/><span>View</span><ChevronDown className="fb-cmd-chevron"/></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="fb-menu">
            <DropdownMenuLabel>Layout</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setView("details")}>
              <Check className={view === "details" ? "fb-menu-check" : "fb-menu-check fb-menu-check-hidden"}/><Rows3/><span>Details</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setView("grid")}>
              <Check className={view === "grid" ? "fb-menu-check" : "fb-menu-check fb-menu-check-hidden"}/><LayoutGrid/><span>Large icons</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator/>
            <DropdownMenuItem onSelect={togglePreviewPane}>
              <Check className={previewOpen ? "fb-menu-check" : "fb-menu-check fb-menu-check-hidden"}/><PanelRight/><span>Preview pane</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleDetailsPane}>
              <Check className={detailsOpen ? "fb-menu-check" : "fb-menu-check fb-menu-check-hidden"}/><Info/><span>Details pane</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button className="fb-cmd fb-cmd-more" variant="ghost" size="icon" aria-label="More actions"><Ellipsis/></Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>More actions</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="fb-menu">
            <DropdownMenuItem onSelect={() => void load(undefined, true)} disabled={busy || loading}><RefreshCw/><span>Refresh</span></DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void copyPath()}><Copy/><span>Copy path</span></DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void shareSelected()}><Share2/><span>Share link</span></DropdownMenuItem>
            <DropdownMenuSeparator/>
            <DropdownMenuItem onSelect={toggleAllChecked}><Check/><span>{allChecked ? "Clear selection" : "Select all"}</span></DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setCheckedPaths([])} disabled={!checkedPaths.length}><X/><span>Clear selection</span></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="fb-command-status" role="status" aria-live="polite">{busy ? "Saving…" : notice || subtitle}</span>
        <span className="fb-command-sep" aria-hidden="true"/>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className={previewOpen ? "fb-pane-btn active" : "fb-pane-btn"} onClick={togglePreviewPane} aria-label="Preview pane" aria-pressed={previewOpen}><PanelRight/></button>
          </TooltipTrigger>
          <TooltipContent>Preview pane (Alt+P)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className={detailsOpen ? "fb-pane-btn active" : "fb-pane-btn"} onClick={toggleDetailsPane} aria-label="Details pane" aria-pressed={detailsOpen}><Info/></button>
          </TooltipTrigger>
          <TooltipContent>Details pane (Alt+I)</TooltipContent>
        </Tooltip>
      </div>
    </header>

    <section className="file-manager-body fb-body">
      <aside className="fb-sidebar">
        <div className="fb-side-block">
          <p className="fb-side-title">Quick access</p>
          <button type="button" className={!searching && place === "browse" && !currentFolder ? "fb-side-link active" : "fb-side-link"} onClick={() => navigate("")}><Home aria-hidden="true"/><span>Home</span><em>{entries.length}</em></button>
          <button type="button" className={!searching && place === "recent" ? "fb-side-link active" : "fb-side-link"} onClick={() => { setPlace("recent"); setQuery(""); setSelectedPath(""); setEditing(null); }}><Icons.clock aria-hidden="true"/><span>Recent</span><em>{recent.length}</em></button>
        </div>
        <div className="fb-side-block fb-side-projects">
          <p className="fb-side-title">Projects</p>
          {projects.map(project => <button
            type="button"
            key={project.path}
            className={currentFolder === project.path || currentFolder.startsWith(`${project.path}/`) ? "fb-side-link active" : "fb-side-link"}
            onClick={() => jumpTo(project.path)}
            title={project.path}
          ><Folder aria-hidden="true"/><span>{project.name}</span><em>{project.children?.length ?? 0}</em></button>)}
          {!projects.length && !loading && <p className="fb-side-empty">Empty</p>}
        </div>
        {sizeSummaryVisible && <div className="fb-size-summary" title={selectedEntry?.path || currentFolder || "RAMSport files"}>
          <span className="fb-size-summary-icon"><Folder aria-hidden="true"/></span>
          <div className="fb-size-summary-copy">
            <b>{formatBytes(sizeSummaryBytes)}</b>
            <small>{sizeSummaryNote}</small>
          </div>
        </div>}
      </aside>

      <div className="fb-main">
        {!loading && displayEntries.length > 0 && view === "details" && <div className="fb-columns">
          <span className="fb-check-cell">
            <button
              type="button"
              className={`fb-check${allChecked ? " checked" : ""}${someChecked ? " mixed" : ""}`}
              role="checkbox"
              aria-checked={allChecked ? true : someChecked ? "mixed" : false}
              aria-label={allChecked ? "Clear selection" : "Select all"}
              onClick={toggleAllChecked}
            ><Check/></button>
          </span>
          <button type="button" className="fb-col-sort" aria-pressed={sort === "name"} aria-label={sort === "name" ? "Name, sorted ascending" : "Sort by name"} onClick={() => setSort("name")}>Name{sort === "name" && <ChevronDown aria-hidden="true"/>}</button>
          <button type="button" className="fb-col-sort" aria-pressed={sort === "modified"} aria-label={sort === "modified" ? "Date modified, sorted ascending" : "Sort by date modified"} onClick={() => setSort("modified")}>Date modified{sort === "modified" && <ChevronDown aria-hidden="true"/>}</button>
          <button type="button" className="fb-col-sort" aria-pressed={sort === "type"} aria-label={sort === "type" ? "Type, sorted ascending" : "Sort by type"} onClick={() => setSort("type")}>Type{sort === "type" && <ChevronDown aria-hidden="true"/>}</button>
          <button type="button" className="fb-col-sort" aria-pressed={sort === "size"} aria-label={sort === "size" ? "Size, sorted ascending" : "Sort by size"} onClick={() => setSort("size")}>Size{sort === "size" && <ChevronDown aria-hidden="true"/>}</button>
        </div>}

        <div className="fb-scroll">
          {displayEntries.length
            ? <FileBrowser
                entries={displayEntries}
                selectedPath={selectedPath}
                checkedPaths={checkedSet}
                onToggleChecked={toggleChecked}
                editing={editing}
                onSelect={selectEntry}
                onOpen={activateEntry}
                onRename={beginRename}
                onDelete={entry => void removeEntry(entry)}
                onCreateFolder={entry => void createFolderInline(entry.path)}
                onCreateFile={(entry, kind) => void createDocumentInline(kind, entry.path)}
                onEditingChange={updateEditingValue}
                onEditingCommit={value => void commitEditing(value)}
                onEditingCancel={cancelEditing}
                onNavigateUp={goUp}
                showPath={showPath}
                view={view}
              />
            : emptyState()}
        </div>

        <footer className="fb-status">
          <span className="fb-status-count">{displayEntries.length} item{displayEntries.length === 1 ? "" : "s"}</span>
          {checkedPaths.length > 0 && <span className="fb-status-selected">{checkedPaths.length} selected</span>}
          <span className="fb-status-message" role="status" aria-live="polite">{busy ? "Saving…" : notice || subtitle}</span>
          <span className="fb-status-spacer"/>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" className={view === "details" ? "fb-status-view active" : "fb-status-view"} onClick={() => setView("details")} aria-label="Details view" aria-pressed={view === "details"}><Rows3/></button>
            </TooltipTrigger>
            <TooltipContent>Details view</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" className={view === "grid" ? "fb-status-view active" : "fb-status-view"} onClick={() => setView("grid")} aria-label="Large icons" aria-pressed={view === "grid"}><LayoutGrid/></button>
            </TooltipTrigger>
            <TooltipContent>Large icons</TooltipContent>
          </Tooltip>
        </footer>
      </div>

      {(previewOpen || detailsOpen) && <section className={`file-preview fb-preview${detailsOpen ? " fb-details-pane" : ""}`} aria-label={detailsOpen ? "Selected file details" : "Selected file preview"}>
        <div
          className="fb-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize details pane"
          aria-valuemin={PREVIEW_MIN}
          aria-valuemax={PREVIEW_MAX}
          aria-valuenow={previewWidth}
          tabIndex={0}
          onPointerDown={startPreviewResize}
          onKeyDown={resizePreviewByKeyboard}
          onDoubleClick={() => setPreviewWidth(PREVIEW_DEFAULT)}
          title="Drag to resize — double-click to reset"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className="fb-preview-close" onClick={closeRightPane} aria-label={detailsOpen ? "Hide details pane" : "Hide preview pane"}><X/></button>
          </TooltipTrigger>
          <TooltipContent>{detailsOpen ? "Hide details pane (Alt+I)" : "Hide preview pane (Alt+P)"}</TooltipContent>
        </Tooltip>
        {detailsOpen ? detailsNode : previewNode}
      </section>}
    </section>
  </main>;
}
