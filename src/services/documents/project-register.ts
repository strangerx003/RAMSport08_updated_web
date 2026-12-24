import { apiFetch } from "@/lib/api-client";
import { REGISTER_UPDATED_EVENT } from "@/data/events";
import { isAssetList, readAssetsIfPresent, starterAssets, type Asset } from "@/data/workspace";
import { clientStore } from "@/lib/client-store";
import { loadDocument } from "@/services/documents/client";

/**
 * Every RAMSport module must originate its component list from the project's
 * Data Register. A module document lives somewhere inside a project folder, so
 * the owning project is the first path segment.
 *
 * Projects are plain folders now, so the register can live wherever the user
 * created it. The resolver is deliberately tolerant:
 *   1. the project file listing, preferring `Project/Data Register/Project.data`;
 *   2. any `*.data` file anywhere under `Project/Data Register/`;
 *   3. any other `*.data` file anywhere under `Project/`;
 *   4. a legacy register saved against this module's own document scope;
 *   5. the built-in starter register as a last resort.
 */
export type ProjectRegister = {
  assets: Asset[];
  /** Human-readable description of where the assets came from. */
  source: string;
  /** Path of the Data Register document, when one was found. */
  registerPath: string | null;
};

type ListedEntry = { name: string; path: string; type: string; children?: ListedEntry[] };

const registerStore = clientStore("project-register", () => ({
  cache: new Map<string, { value: ProjectRegister; at: number }>(),
  requests: new Map<string, Promise<ProjectRegister>>(),
}));
const registerCache = registerStore.cache;
const registerRequests = registerStore.requests;
const REGISTER_CACHE_TTL_MS = 30_000;

function clearRegisterCache() {
  registerCache.clear();
  registerRequests.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("ramsport-session-cleared", clearRegisterCache);
  window.addEventListener("ramsport-register-updated", clearRegisterCache);
}

function projectOf(modulePath?: string) {
  return (modulePath ?? "").split("/").filter(Boolean)[0] ?? "";
}

async function readRegisterFile(path: string): Promise<Asset[] | null> {
  const data = await loadDocument(path);
  return isAssetList(data) ? data : null;
}

function isDataEntry(entry: ListedEntry) {
  return entry.type === "data" || entry.name.toLowerCase().endsWith(".data");
}

function findDataFile(entries: ListedEntry[], project: string): string | null {
  const root = entries.find(entry => entry.path === project);
  if (!root) return null;

  const dataFiles: ListedEntry[] = [];
  const visit = (entry: ListedEntry) => {
    if (isDataEntry(entry)) dataFiles.push(entry);
    entry.children?.forEach(visit);
  };
  visit(root);
  if (!dataFiles.length) return null;

  const registerFolder = `${project}/Data Register/`;
  const inRegisterFolder = dataFiles.filter(entry => entry.path.startsWith(registerFolder));
  const pool = inRegisterFolder.length ? inRegisterFolder : dataFiles;
  const canonicalName = `${project}.data`.toLowerCase();
  return (pool.find(entry => entry.name.toLowerCase() === canonicalName) ?? pool[0]).path;
}

async function listRegisterPath(project: string): Promise<string | null> {
  try {
    const response = await apiFetch("/api/files", { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json() as { entries?: ListedEntry[] };
    return Array.isArray(payload.entries) ? findDataFile(payload.entries, project) : null;
  } catch {
    return null;
  }
}

async function resolveProjectRegister(modulePath?: string): Promise<ProjectRegister> {
  const project = projectOf(modulePath);

  if (project) {
    // List the project first: probing a canonical path that does not exist
    // would log a failed request every time a module opens.
    const listed = await listRegisterPath(project);
    if (listed) {
      const assets = await readRegisterFile(listed);
      if (assets) return { assets, source: `${project} — ${listed.split("/").slice(1).join("/")}`, registerPath: listed };
    }
  }

  const legacy = await readAssetsIfPresent(modulePath);
  if (legacy) return { assets: legacy, source: "Module register snapshot", registerPath: null };

  return { assets: starterAssets, source: "Starter register (no project Data Register found)", registerPath: null };
}

export async function loadProjectRegister(modulePath?: string, force = false): Promise<ProjectRegister> {
  // All modules in one project use the same register. Cache by project rather
  // than by module document so opening a workbench set does not issue one
  // directory/content request per module (the classic N+1 pattern).
  const project = projectOf(modulePath);
  const key = project || modulePath || "";
  const cached = registerCache.get(key);
  if (!force && cached && Date.now() - cached.at < REGISTER_CACHE_TTL_MS) return cached.value;
  if (!force) {
    const pending = registerRequests.get(key);
    if (pending) return pending;
  }
  const request = resolveProjectRegister(modulePath)
    .then(value => {
      registerCache.set(key, { value, at: Date.now() });
      return value;
    })
    .finally(() => { registerRequests.delete(key); });
  registerRequests.set(key, request);
  return request;
}
