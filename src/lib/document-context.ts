"use client";

import { useSyncExternalStore } from "react";
import { documentKindForExtension, type DocumentKind } from "./document-kinds";

export type { DocumentKind };

export type DocumentContext = {
  kind: DocumentKind;
  /** Project folder name, the first path segment. */
  project: string;
  /** Folder segments between the project and the file. */
  folder: string;
  /** Full path relative to the account project root. */
  path: string;
  /** File name shown in the breadcrumb and workspace header. */
  name: string;
};

const KIND_BY_TYPE: Record<string, DocumentKind> = { rbd: "rbd", fta: "fta", data: "data", weibull: "weibull", mil217f: "mil217f", fmeca: "fmeca", lccpm: "lccpm", lcccm: "lcccm", spares: "spares" };

export function documentKindForPath(filePath: string): DocumentKind | null {
  const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
  return documentKindForExtension(extension);
}

export function documentKindForType(type: string): DocumentKind | null {
  return KIND_BY_TYPE[type] ?? null;
}

export function documentRoute(kind: DocumentKind) {
  if (kind === "data") return "/data-register";
  if (kind === "mil217f") return "/mil-std-217f";
  if (kind === "lccpm") return "/lcc-pm";
  if (kind === "lcccm") return "/lcc-cm";
  if (kind === "spares") return "/spare-parts";
  return `/${kind}`;
}

export function documentHref(path: string): string {
  const kind = documentKindForPath(path);
  if (!kind) return "";
  const project = path.split("/")[0] || "";
  const params = new URLSearchParams({ project, file: path });
  return `${documentRoute(kind)}?${params.toString()}`;
}

export function folderHref(folderPath: string) {
  if (!folderPath) return "/dashboard";
  return `/dashboard?${new URLSearchParams({ folder: folderPath }).toString()}`;
}

export function parseDocumentContext(search: string): DocumentContext | null {
  const params = new URLSearchParams(search);
  const filePath = (params.get("file") || "").trim();
  const kind = documentKindForPath(filePath);
  if (!filePath || !kind || filePath.length > 400) return null;
  const segments = filePath.split("/").filter(Boolean);
  if (segments.length < 2 || segments.some(segment => segment === "." || segment === "..")) return null;
  const project = (params.get("project") || segments[0]).trim();
  return {
    kind,
    project,
    folder: segments.slice(1, -1).join("/"),
    path: segments.join("/"),
    name: segments.at(-1) ?? "Untitled",
  };
}

const noopSubscribe = () => () => undefined;
function subscribeToLocation(onChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("popstate", onChange);
  // The App Router updates the URL around the same commit that mounts a new
  // page. Re-check once after mount so a render that raced the push still
  // resolves the document immediately, without a second network load.
  const timer = window.setTimeout(onChange, 0);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("popstate", onChange);
  };
}

let lastSearch: string | null = null;
let lastContext: DocumentContext | null = null;

function readContextSnapshot(): DocumentContext | null {
  if (typeof window === "undefined") return null;
  const search = window.location.search;
  if (search === lastSearch) return lastContext;
  lastSearch = search;
  lastContext = parseDocumentContext(search);
  return lastContext;
}

function readServerSnapshot(): DocumentContext | null {
  return null;
}

/**
 * Reads the open-document context from the address bar. Client-side module
 * switches resolve it during the first render (instead of a second effect
 * pass), so each workbench starts one data load with the correct document
 * scope instead of loading the unscoped scratchpad first.
 */
export function useDocumentContext(expected?: DocumentKind): DocumentContext | null {
  const context = useSyncExternalStore(
    typeof window === "undefined" ? noopSubscribe : subscribeToLocation,
    readContextSnapshot,
    readServerSnapshot,
  );
  if (!context) return null;
  if (expected && context.kind !== expected) return null;
  return context;
}
