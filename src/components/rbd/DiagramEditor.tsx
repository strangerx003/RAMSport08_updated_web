"use client";

import { apiFetch } from "@/lib/api-client";

import { DragEvent as ReactDragEvent, Fragment, PointerEvent as ReactPointerEvent, type CSSProperties, useEffect, useRef, useState } from "react";
import { canvasGridMetrics, DEFAULT_CANVAS_ZOOM, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM, zoomCanvasAtPointer } from "@/engine/canvas-zoom";
import { componentAvailability, meanTimeBetweenFailures, type RbdAnalysis, type RbdComponentPayload } from "@/lib/analysis-types";
import { lockRbdConnectionPorts, lockedPortPoint, routeRbdConnection, type PortSide } from "@/engine/rbd-routing";
import { Icons } from "@/lib/icons";
import { Asset, DiagramEdge, DiagramNode, DiagramReportRow, DiagramState, RbdGroup, RBD_GROUPS_UPDATED_EVENT, REGISTER_UPDATED_EVENT, flushDiagramSaves, isDiagramState, queueDiagramSave, readAssets, readDiagram, readRbdGroups, saveRbdGroups, starterAssets } from "@/data/workspace";
import { loadDocument, queueDocumentSave, saveDocument } from "@/services/documents/client";
import { readSaveLocations } from "@/services/documents/save-locations";
import { loadProjectRegister } from "@/services/documents/project-register";
import { Spinner } from "@/components/ui/spinner";
import { useAppDialog } from "@/components/ui/app-dialog";
import { notifyError } from "@/lib/notify";
import { ModuleKpis } from "@/components/layout/header-kpis";
import { formatRate, type RateDisplayMode } from "@/lib/rate-format";
import { RateFormatToggle, useRateDisplay } from "@/components/ui/rate-format-toggle";
import SaveDialog from "@/components/documents/SaveDialog";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";

type Mode = "rbd" | "fta";
type GateType = "gate and" | "gate or" | "gate xor" | "gate not";
const blankDiagram: DiagramState = { nodes: [], edges: [] };
const BLOCK_WIDTH = 196;
const BLOCK_HEIGHT = 108;

function engineeringNumber(value: number, mode: RateDisplayMode = "scientific") {
  if (!Number.isFinite(value)) return "—";
  return formatRate(value, mode);
}

function configurationNumbers(configuration = "") {
  const match = configuration.match(/(\d+)\s*oo\s*(\d+)/i);
  return match ? { r: Number(match[1]), n: Number(match[2]) } : { r: "", n: "" };
}

export function createDiagramReportRows(mode: Mode, nodes: DiagramNode[], assets: Asset[] = starterAssets, groups: RbdGroup[] = [], rateMode: RateDisplayMode = "scientific"): DiagramReportRow[] {
  return nodes.filter(node => node.assetId || node.groupId).sort((first, second) => first.x - second.x || first.y - second.y).map(node => {
    const asset = assets.find(item => item.id === node.assetId);
    const group = groups.find(item => item.id === node.groupId);
    const lambda = asset?.lambda ?? node.failureRate ?? 0;
    const mttr = asset?.mttr ?? node.mttr ?? 0;
    const availability = componentAvailability({ lambda, mttr });
    const systemLambda = group?.failureRate ?? lambda;
    const systemMttr = group?.mttr ?? mttr;
    const systemAvailability = group?.availability ?? availability;
    const systemMtbf = group?.mtbf ?? meanTimeBetweenFailures(systemLambda);
    const configuration = group?.configuration ?? "";
    const { n, r } = configurationNumbers(configuration);
    return {
      reference: asset?.tag ?? group?.tag ?? node.title,
      component: asset?.description ?? group?.name ?? node.subtitle,
      type: node.groupId ? configuration || "Reusable RBD group" : mode === "rbd" ? "Reliability block" : "Basic event",
      failureRate: engineeringNumber(lambda, rateMode), mtbf: lambda ? Math.round(meanTimeBetweenFailures(lambda)).toLocaleString() : "—", mttr: mttr.toFixed(2), availability: `${(availability * 100).toFixed(5)}%`,
      description: asset?.description ?? group?.name ?? node.subtitle,
      quantity: configuration || asset?.qty || 1, n, r,
      componentMtbf: lambda ? Math.round(meanTimeBetweenFailures(lambda)).toLocaleString() : "—",
      componentFailureRate: engineeringNumber(lambda, rateMode), componentMttr: mttr.toFixed(2), componentAvailability: availability.toFixed(6),
      systemMtbf: Number.isFinite(systemMtbf) ? Math.round(systemMtbf).toLocaleString() : "—",
      systemFailureRate: engineeringNumber(systemLambda, rateMode), systemMttr: systemMttr.toFixed(2), systemAvailability: systemAvailability.toFixed(6),
      lambdaMttr: engineeringNumber(lambda * mttr, rateMode),
    };
  });
}

function isGate(node?: DiagramNode) { return Boolean(node?.type.startsWith("gate ")); }
function gateLabel(type: string) { return type.replace("gate ", "").toUpperCase(); }
/** A logic gate has a single output: keep only the first connector leaving it. */
function uniqueGateOutputs(nodes: DiagramNode[], edges: DiagramEdge[]) {
  const used = new Set<number>();
  return edges.filter(edge => {
    if (!isGate(nodes.find(node => node.id === edge.from))) return true;
    if (used.has(edge.from)) return false;
    used.add(edge.from);
    return true;
  });
}
/** Redundant blocks are drawn as a stack of up to three cards. */
function redundancyStackOffsets(node: DiagramNode) {
  if (!node.n || !node.r || node.n < 2) return [];
  return node.n >= 3 ? [14, 7] : [7];
}
function separateOverlappingNodes(nodes: DiagramNode[], movingIds: number[]) {
  const moving = new Set(movingIds);
  const placed = nodes.filter(node => !moving.has(node.id));
  return nodes.map(node => {
    if (!moving.has(node.id) || isGate(node)) return node;
    let candidate = { ...node };
    const overlaps = (other: DiagramNode) => candidate.x < other.x + BLOCK_WIDTH + 12 && candidate.x + BLOCK_WIDTH + 12 > other.x && candidate.y < other.y + BLOCK_HEIGHT + 12 && candidate.y + BLOCK_HEIGHT + 12 > other.y;
    while (placed.some(overlaps)) candidate = { ...candidate, y: candidate.y + BLOCK_HEIGHT + 24 };
    placed.push(candidate);
    return candidate;
  });
}

export default function DiagramEditor({ mode, documentPath, onReportChange }: { mode: Mode; documentPath?: string; onReportChange?: (rows: DiagramReportRow[]) => void }) {
  const dialog = useAppDialog();
  const rate = useRateDisplay("lambda");
  const [nodes, setNodes] = useState<DiagramNode[]>([]);
  const [edges, setEdges] = useState<DiagramEdge[]>([]);
  const [assets, setAssets] = useState<Asset[]>(starterAssets);
  const [registerPath, setRegisterPath] = useState<string | null>(null);
  const [groups, setGroups] = useState<RbdGroup[]>([]);
  const [selected, setSelected] = useState(0);
  const [selectedNodes, setSelectedNodes] = useState<number[]>([]);
  const [zoom, setZoom] = useState(DEFAULT_CANVAS_ZOOM);
  const [analysis, setAnalysis] = useState<RbdAnalysis | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [paneOpen, setPaneOpen] = useState(true);
  const [explanationVisible, setExplanationVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [selectedEdge, setSelectedEdge] = useState<number | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [search, setSearch] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const hydratedPath = useRef<string | null>(null);
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [libraryWidth, setLibraryWidth] = useState(220);
  const [portDrag, setPortDrag] = useState<{ from: number; side: PortSide; start: { x: number; y: number }; current: { x: number; y: number } } | null>(null);
  const [pendingGate, setPendingGate] = useState<{ from: number; to: number } | null>(null);
  const [gateMenu, setGateMenu] = useState<{ nodeId: number; x: number; y: number } | null>(null);
  const [groupMenu, setGroupMenu] = useState<{ x: number; y: number; nodeId?: number } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const [groupDialog, setGroupDialog] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupError, setGroupError] = useState("");
  const [selectionBox, setSelectionBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const undoStack = useRef<DiagramState[]>([]);
  const redoStack = useRef<DiagramState[]>([]);
  const latest = useRef<DiagramState>(blankDiagram);
  const libraryDragInProgress = useRef(false);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const spaceHeld = useRef(false);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  // Wheel zooming needs a non-passive listener on the canvas itself so the
  // browser cannot interpret Ctrl+wheel as page zoom or scroll a parent page.
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const handleWheel = (event: WheelEvent) => {
      if ((event.target as HTMLElement).closest(".workbench-status")) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = wrap.getBoundingClientRect();
      const result = zoomCanvasAtPointer(zoomRef.current, panRef.current, { x: event.clientX - rect.left, y: event.clientY - rect.top }, event.deltaY);
      if (result.zoom === zoomRef.current) return;
      const nextPan = { x: Math.round(result.pan.x), y: Math.round(result.pan.y) };
      zoomRef.current = result.zoom;
      panRef.current = nextPan;
      setZoom(result.zoom);
      setPan(nextPan);
    };
    wrap.addEventListener("wheel", handleWheel, { passive: false });
    return () => wrap.removeEventListener("wheel", handleWheel);
  }, []);

  // Hold Space to temporarily pan the canvas, like familiar diagram editors.
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => Boolean((target as HTMLElement | null)?.closest("input,textarea,select,button,a,[contenteditable='true']"));
    const finish = () => { spaceHeld.current = false; canvasWrapRef.current?.classList.remove("space-pan"); };
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isTyping(event.target)) return;
      spaceHeld.current = true;
      canvasWrapRef.current?.classList.add("space-pan");
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => { if (event.code === "Space") finish(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", finish);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", finish); };
  }, []);

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const libraryPromise = Promise.all([
        readAssets(documentPath),
        mode === "rbd" ? readRbdGroups(documentPath) : Promise.resolve([] as RbdGroup[]),
        loadProjectRegister(documentPath).catch(() => null),
      ]);
      const documentPromise = documentPath ? loadDocument(documentPath) : null;
      const saved = await readDiagram(mode, blankDiagram, documentPath);
      if (!active) return;
      const normalizedEdges = uniqueGateOutputs(saved.nodes, mode === "rbd" ? lockRbdConnectionPorts(saved.nodes, saved.edges) : saved.edges);
      latest.current = { nodes: saved.nodes, edges: normalizedEdges };
      setNodes(saved.nodes); setEdges(normalizedEdges); setSelected(0); setSelectedNodes([]);

      // The component library always originates from the project Data Register.
      const [snapshotAssets, snapshotGroups, projectRegister] = await libraryPromise;
      if (!active) return;
      setAssets(projectRegister?.assets ?? snapshotAssets);
      setRegisterPath(projectRegister?.registerPath ?? null);
      setGroups(snapshotGroups);

      if (!documentPath) {
        hydratedPath.current = "";
        setHydrated(true);
        // Resume the file this account saved into last from the server.
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations[mode];
        if (typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isDiagramState(remote)) return;
        const remoteEdges = uniqueGateOutputs(remote.nodes, mode === "rbd" ? lockRbdConnectionPorts(remote.nodes, remote.edges) : remote.edges);
        latest.current = { nodes: remote.nodes, edges: remoteEdges };
        setNodes(remote.nodes); setEdges(remoteEdges); setSelected(0); setSelectedNodes([]);
        hydratedPath.current = remembered;
        setSaveTarget(remembered);
        const register = await loadProjectRegister(remembered);
        if (!active) return;
        setAssets(register.assets);
        setRegisterPath(register.registerPath);
      } else {
        hydratedPath.current = null;
        setHydrated(false);
        const remote = await documentPromise;
        if (!active) return;
        if (isDiagramState(remote) && (remote.nodes.length || remote.edges.length)) {
          const remoteEdges = uniqueGateOutputs(remote.nodes, mode === "rbd" ? lockRbdConnectionPorts(remote.nodes, remote.edges) : remote.edges);
          latest.current = { nodes: remote.nodes, edges: remoteEdges };
          setNodes(remote.nodes); setEdges(remoteEdges); setSelected(0); setSelectedNodes([]);
        }
        hydratedPath.current = documentPath;
        setHydrated(true);
      }
    })();
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent<Asset[]>).detail;
      if (Array.isArray(detail)) { setAssets(detail); return; }
      void loadProjectRegister(documentPath).then(result => { setAssets(result.assets); setRegisterPath(result.registerPath); }).catch(() => undefined);
    };
    const refreshGroups = (event: Event) => {
      const detail = (event as CustomEvent<RbdGroup[]>).detail;
      if (Array.isArray(detail)) { setGroups(detail); return; }
      void readRbdGroups(documentPath).then(setGroups);
    };
    window.addEventListener(REGISTER_UPDATED_EVENT, refresh); window.addEventListener(RBD_GROUPS_UPDATED_EVENT, refreshGroups);
    return () => { active = false; window.removeEventListener(REGISTER_UPDATED_EVENT, refresh); window.removeEventListener(RBD_GROUPS_UPDATED_EVENT, refreshGroups); };
  }, [mode, documentPath]);

  useEffect(() => {
    latest.current = { nodes, edges };
    if (hydrated && (!saveTarget || hydratedPath.current === saveTarget)) {
      queueDiagramSave(mode, { nodes, edges }, saveTarget ?? undefined);
      if (saveTarget) queueDocumentSave(saveTarget, { nodes, edges });
      const rows = createDiagramReportRows(mode, nodes, assets, groups, rate.mode);
      if (mode === "rbd" && analysis) rows.push({ reference: "SYSTEM", component: "Overall connected RBD", type: analysis.configuration, failureRate: engineeringNumber(analysis.failureRate, rate.mode), mtbf: Number.isFinite(analysis.mtbf) ? Math.round(analysis.mtbf).toLocaleString() : "—", mttr: analysis.mttr.toFixed(2), availability: `${(analysis.availability * 100).toFixed(5)}%`, description: "Overall connected RBD", quantity: "", n: analysis.koon?.n ?? "", r: analysis.koon?.k ?? "", componentMtbf: "", componentFailureRate: "", componentMttr: "", componentAvailability: "", systemMtbf: Number.isFinite(analysis.mtbf) ? Math.round(analysis.mtbf).toLocaleString() : "—", systemFailureRate: engineeringNumber(analysis.failureRate, rate.mode), systemMttr: analysis.mttr.toFixed(2), systemAvailability: analysis.availability.toFixed(6), lambdaMttr: engineeringNumber(analysis.failureRate * analysis.mttr, rate.mode) });
      onReportChange?.(rows);
    }
  }, [nodes, edges, assets, groups, hydrated, mode, saveTarget, onReportChange, analysis, rate.mode]);

  useEffect(() => {
    const keyHandler = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement).tagName;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void saveNow(); }
      if (event.key === "Delete" && !["INPUT", "SELECT", "TEXTAREA"].includes(tag)) selectedEdge !== null ? removeSelectedEdge() : (selectedNodes.length || selected) && removeSelected();
    };
    window.addEventListener("keydown", keyHandler);
    return () => window.removeEventListener("keydown", keyHandler);
  });

  const filteredAssets = assets.filter(asset => `${asset.tag} ${asset.description} ${asset.system}`.toLowerCase().includes(search.toLowerCase()));
  const filteredGroups = groups.filter(group => `${group.tag} ${group.name} ${group.configuration}`.toLowerCase().includes(search.toLowerCase()));

  function remember() { undoStack.current.push(structuredClone(latest.current)); if (undoStack.current.length > 60) undoStack.current.shift(); redoStack.current = []; }
  function restore(state: DiagramState) { setNodes(state.nodes); setEdges(uniqueGateOutputs(state.nodes, mode === "rbd" ? lockRbdConnectionPorts(state.nodes, state.edges) : state.edges)); setSelected(0); setSelectedNodes([]); setSelectedEdge(null); setAnalysis(null); setResultVisible(false); }
  function undo() { const state = undoStack.current.pop(); if (!state) return; redoStack.current.push(structuredClone(latest.current)); restore(state); }
  function redo() { const state = redoStack.current.pop(); if (!state) return; undoStack.current.push(structuredClone(latest.current)); restore(state); }

  function nodeMetrics(node: DiagramNode) {
    const asset = node.assetId ? assets.find(item => item.id === node.assetId) : undefined;
    const failureRate = asset?.lambda ?? node.failureRate ?? 0;
    const mttr = asset?.mttr ?? node.mttr ?? 0;
    return { failureRate, mttr, availability: componentAvailability({ lambda: failureRate, mttr }) };
  }

  async function configureRedundancy(node: DiagramNode) {
    const minimumText = await dialog.prompt({
      title: "Redundancy configuration",
      message: "Set how many channels must keep working out of the installed quantity.",
      label: "Minimum required quantity (R)",
      defaultValue: String(node.r ?? 1),
      inputType: "number",
      confirmLabel: "Next",
    });
    if (minimumText === null) return;
    const minimum = Number(minimumText);
    if (!Number.isInteger(minimum) || minimum < 1) { notifyError("R must be a whole number of at least 1."); return; }
    const totalText = await dialog.prompt({
      title: "Redundancy configuration",
      message: `At least ${minimum} channel${minimum === 1 ? "" : "s"} must operate.`,
      label: "Total installed quantity (N)",
      defaultValue: String(node.n ?? Math.max(2, minimum)),
      inputType: "number",
      confirmLabel: "Apply",
    });
    if (totalText === null) return;
    const total = Number(totalText);
    if (!Number.isInteger(total) || total < minimum) { notifyError("N must be a whole number greater than or equal to R."); return; }
    remember(); setNodes(current => current.map(item => item.id === node.id ? { ...item, r: minimum, n: total } : item)); setGroupMenu(null); invalidateAnalysis();
  }

  function rbdComponents(sourceNodes = nodes): RbdComponentPayload[] {
    return sourceNodes.filter(node => node.assetId || node.groupId).map(node => ({
      id: node.id,
      x: node.x,
      ...nodeMetrics(node),
      ...(node.n && node.r && node.n > 1 ? { n: node.n, r: node.r } : {}),
    }));
  }

  async function calculateRbdRemote(components: RbdComponentPayload[], links: { from: number; to: number }[]): Promise<RbdAnalysis> {
    const response = await apiFetch("/api/rbd/calculate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ components, links }), cache: "no-store" });
    const payload = await response.json().catch(() => null) as RbdAnalysis | { error?: string } | null;
    if (!response.ok || !payload || "error" in payload) throw new Error((payload as { error?: string } | null)?.error || "RBD calculation failed.");
    return payload as RbdAnalysis;
  }

  async function runAnalysis() {
    const components = rbdComponents();
    if (!components.length) { setAnalysis(null); setResultVisible(false); notifyError("Add at least one component before calculating the RBD."); return; }
    setCalculating(true);
    try {
      const result = await calculateRbdRemote(components, edges.map(edge => ({ from: edge.from, to: edge.to })));
      setAnalysis(result);
      setResultVisible(result.configuration !== "Open");
      setPaneOpen(result.configuration !== "Open");
      if (result.configuration === "Open") notifyError("No complete RBD path was found.", result.note || "Connect the required blocks, then calculate again.");
      else setNotice("");
    } catch (error) {
      setAnalysis(null); setResultVisible(false);
      notifyError(error instanceof Error ? error.message : "RBD calculation failed.");
    } finally {
      setCalculating(false);
    }
  }

  function nextPosition() { const index = nodes.filter(node => !isGate(node)).length; return { x: 75 + index % 4 * 245, y: 90 + Math.floor(index / 4) * 165 }; }
  function invalidateAnalysis() { setAnalysis(null); setResultVisible(false); }

  async function saveNow() {
    if (!saveTarget) { setSaveOpen(true); return; }
    setSaving(true);
    flushDiagramSaves();
    const saved = await saveDocument(saveTarget, { nodes, edges }, true);
    setSaving(false);
    if (!saved) notifyError("Save failed.", "Your latest changes remain open; check the connection and try again.");
  }

  function handleSaved(path: string) {
    hydratedPath.current = path;
    setSaveTarget(path);
    const params = new URLSearchParams(window.location.search);
    params.set("project", path.split("/")[0] || "");
    params.set("file", path);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  async function clearDiagram() {
    if (nodes.length && !(await dialog.confirm({
      title: "Clear the complete diagram.",
      message: "Every block, connection and group placement on the canvas will be removed. The saved file is updated on the next save.",
      confirmLabel: "Clear diagram",
      tone: "danger",
    }))) return;
    remember(); setNodes([]); setEdges([]); setSelected(0); setSelectedNodes([]); setSelectedEdge(null); setAnalysis(null);
  }

  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  const saveName = saveTarget?.split("/").pop() || `Untitled ${mode.toUpperCase()}`;

  function selectOnly(id: number) { setSelected(id); setSelectedNodes(id ? [id] : []); setSelectedEdge(null); if (id && !analysis) setPaneOpen(true); }
  function addAsset(asset: Asset, position = nextPosition(), select = true) { remember(); const id = Math.max(0, ...nodes.map(node => node.id)) + 1; setNodes(current => separateOverlappingNodes([...current, { id, ...position, type: mode === "rbd" ? "block" : "event basic", title: asset.tag, subtitle: asset.description, assetId: asset.id }], [id])); if (select) selectOnly(id); else { setSelected(0); setSelectedNodes([]); setSelectedEdge(null); } invalidateAnalysis(); }
  function addGroup(group: RbdGroup, position = nextPosition(), select = true) { remember(); const id = Math.max(0, ...nodes.map(node => node.id)) + 1; setNodes(current => separateOverlappingNodes([...current, { id, ...position, type: "group", title: group.tag, subtitle: group.name, groupId: group.id, failureRate: group.failureRate, mttr: group.mttr }], [id])); if (select) selectOnly(id); else { setSelected(0); setSelectedNodes([]); setSelectedEdge(null); } invalidateAnalysis(); }
  function beginLibraryDrag(event: ReactDragEvent<HTMLButtonElement>, payload: object, label: string) {
    libraryDragInProgress.current = true;
    event.dataTransfer.effectAllowed = "copy";
    const data = JSON.stringify(payload);
    event.dataTransfer.setData("application/x-ramsport", data);
    event.dataTransfer.setData("text/plain", data);
    // Browsers can otherwise snapshot the transformed workbench as the drag
    // image, which looks like the whole UI has shifted across the worksheet.
    const preview = document.createElement("div");
    preview.textContent = label;
    preview.style.cssText = "position:fixed;left:-10000px;top:-10000px;width:156px;padding:9px 11px;border:1px solid #16678d;border-left:4px solid #126496;border-radius:6px;background:#fff;color:#173752;font:700 11px Segoe UI,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none";
    document.body.append(preview);
    event.dataTransfer.setDragImage(preview, 16, 16);
    window.setTimeout(() => preview.remove(), 0);
  }
  // Keep the drag flag briefly after dragend. Browsers may dispatch the source
  // button's click after a successful drop; without this guard it adds a second,
  // selected component even though the dropped component is deliberately idle.
  function endLibraryDrag() { window.setTimeout(() => { libraryDragInProgress.current = false; }, 180); }
  function resizeLibrary(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    const startX = event.clientX, startWidth = libraryWidth;
    const move = (pointer: PointerEvent) => setLibraryWidth(Math.min(420, Math.max(180, startWidth + pointer.clientX - startX)));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  function drop(event: ReactDragEvent<HTMLDivElement>) {
    event.preventDefault(); setDragOver(false);
    try {
      const payload = event.dataTransfer.getData("application/x-ramsport") || event.dataTransfer.getData("text/plain");
      const { id, groupId } = JSON.parse(payload) as { id?: string; groupId?: string };
      const asset = assets.find(item => item.id === id), group = groups.find(item => item.id === groupId);
      const rect = event.currentTarget.getBoundingClientRect();
      const position = { x: ((event.clientX - rect.left) - pan.x) * 100 / zoom - BLOCK_WIDTH / 2, y: ((event.clientY - rect.top) - pan.y) * 100 / zoom - BLOCK_HEIGHT / 2 };
      if (asset) addAsset(asset, position, false); else if (mode === "rbd" && group) addGroup(group, position, false); else notifyError("That item is not available in the active component library.");
    } catch { notifyError("The dropped item could not be added.", "Drag a component from the library and try again."); }
  }

  function dragNode(event: ReactPointerEvent, node: DiagramNode) {
    if ((event.target as HTMLElement).closest(".port")) return;
    if (panMode || spaceHeld.current) return;
    if (event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      event.preventDefault(); event.stopPropagation();
      const next = selectedNodes.includes(node.id) ? selectedNodes.filter(id => id !== node.id) : [...selectedNodes, node.id];
      setSelectedNodes(next); setSelected(next.length === 1 ? next[0] : 0); setSelectedEdge(null); return;
    }
    event.preventDefault(); event.stopPropagation();
    const movingIds = selectedNodes.includes(node.id) && selectedNodes.length > 1 ? selectedNodes : [node.id];
    if (!selectedNodes.includes(node.id)) selectOnly(node.id);
    else setSelectedEdge(null);
    setGateMenu(null); setGroupMenu(null);
    const original = new Map(nodes.filter(item => movingIds.includes(item.id)).map(item => [item.id, { x: item.x, y: item.y }]));
    const start = { x: event.clientX, y: event.clientY };
    let dragging = false;
    const move = (pointer: PointerEvent) => {
      if (!dragging) {
        if (Math.hypot(pointer.clientX - start.x, pointer.clientY - start.y) < 4) return;
        dragging = true; remember(); invalidateAnalysis();
      }
      setNodes(current => current.map(item => {
        const initial = original.get(item.id); if (!initial) return item;
        return { ...item, x: initial.x + (pointer.clientX - start.x) * 100 / zoom, y: initial.y + (pointer.clientY - start.y) * 100 / zoom };
      }));
    };
    const up = () => { if (dragging) setNodes(current => separateOverlappingNodes(current, movingIds)); else selectOnly(node.id); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function portPoint(node: DiagramNode, side: PortSide) { return lockedPortPoint(node, side); }
  function startPortDrag(event: ReactPointerEvent, node: DiagramNode, side: PortSide) {
    if (panMode || spaceHeld.current) return;
    event.preventDefault(); event.stopPropagation(); selectOnly(node.id);
    const rect = (event.currentTarget.closest(".workbench-canvas-wrap") as HTMLElement)?.getBoundingClientRect();
    const point = (x: number, y: number) => ({ x: ((x - (rect?.left || 0)) - pan.x) * 100 / zoom, y: ((y - (rect?.top || 0)) - pan.y) * 100 / zoom });
    setPortDrag({ from: node.id, side, start: portPoint(node, side), current: point(event.clientX, event.clientY) });
    const move = (pointer: PointerEvent) => setPortDrag(current => current ? { ...current, current: point(pointer.clientX, pointer.clientY) } : null);
    const up = (pointer: PointerEvent) => { const target = document.elementFromPoint(pointer.clientX, pointer.clientY)?.closest<HTMLElement>("[data-port-node]"); const to = Number(target?.dataset.portNode); const toSide = target?.dataset.portSide as PortSide | undefined; if (to && to !== node.id && toSide) connect(node.id, to, side, toSide); else notifyError("Connection not created.", "Release the line on a connection dot of a different block."); setPortDrag(null); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function addEdge(from: number, to: number, fromSide?: PortSide, toSide?: PortSide) {
    remember();
    setEdges(current => {
      if (current.some(edge => (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from))) { notifyError("These two blocks are already connected."); return current; }
      const sourceNode = nodes.find(node => node.id === from);
      if (isGate(sourceNode) && current.some(edge => edge.from === from)) { notifyError("A gate output can connect to only one block.", "Remove the gate's existing outgoing connection before connecting it to another block."); return current; }
      const candidate: DiagramEdge = { from, to, style: "elbow", fromSide, toSide };
      const fixed = mode === "rbd" ? lockRbdConnectionPorts(nodes, [candidate])[0] : candidate;
      return [...current, fixed];
    });
    invalidateAnalysis();
  }
  function connect(from: number, to: number, fromSide?: PortSide, toSide?: PortSide) { const source = nodes.find(node => node.id === from), target = nodes.find(node => node.id === to); if (!source || !target) { notifyError("Connection not created because one of the selected blocks is no longer available."); return; } if (mode === "rbd" || isGate(source) || isGate(target)) addEdge(from, to, fromSide, toSide); else setPendingGate({ from, to }); }
  function confirmGate(type: GateType | "direct") {
    if (!pendingGate) return;
    if (type === "direct") addEdge(pendingGate.from, pendingGate.to);
    else {
      remember(); const from = nodes.find(node => node.id === pendingGate.from), to = nodes.find(node => node.id === pendingGate.to);
      if (from && to) { const id = Math.max(0, ...nodes.map(node => node.id)) + 1; setNodes(current => [...current, { id, x: (from.x + to.x) / 2 + 70, y: (from.y + to.y) / 2 + 30, type, title: gateLabel(type), subtitle: "Logic gate" }]); setEdges(current => [...current, { from: pendingGate.from, to: id, style: "straight" }, { from: id, to: pendingGate.to, style: "straight" }]); setSelected(id); }
    }
    setPendingGate(null);
  }
  function changeGate(nodeId: number, type: GateType) { remember(); setNodes(current => current.map(node => node.id === nodeId ? { ...node, type, title: gateLabel(type) } : node)); setGateMenu(null); }
  function removeSelected() { const ids = selectedNodes.length ? selectedNodes : selected ? [selected] : []; if (!ids.length) return; remember(); setNodes(current => current.filter(node => !ids.includes(node.id))); setEdges(current => current.filter(edge => !ids.includes(edge.from) && !ids.includes(edge.to))); setSelected(0); setSelectedNodes([]); invalidateAnalysis(); }
  function removeSelectedEdge() { if (selectedEdge === null) return; remember(); setEdges(current => current.filter((_, index) => index !== selectedEdge)); setSelectedEdge(null); invalidateAnalysis(); }

  function edgeHandle(edge: DiagramEdge): { x: number; y: number } | null {
    const route = routeRbdConnection(nodes, edge).points;
    if (route.length < 3) return null;
    const segments = route.slice(1).map((second, offset) => {
      const first = route[offset];
      return { index: offset, first, second, length: Math.abs(second.x - first.x) + Math.abs(second.y - first.y) };
    });
    const interior = segments.filter(segment => segment.index > 0 && segment.index < route.length - 2);
    const pool = interior.length ? interior : segments;
    const longest = pool.reduce((best, segment) => segment.length > best.length ? segment : best, pool[0]);
    return { x: (longest.first.x + longest.second.x) / 2, y: (longest.first.y + longest.second.y) / 2 };
  }

  function edgeArrow(edge: DiagramEdge) {
    const points = routeRbdConnection(nodes, edge).points;
    if (points.length < 2) return null;
    const candidates = points.slice(1).map((second, index) => {
      const first = points[index];
      return { first, second, index, length: Math.abs(second.x - first.x) + Math.abs(second.y - first.y) };
    }).filter(segment => segment.length >= 26 && segment.index > 0 && segment.index < points.length - 2);
    const segments = candidates.length ? candidates : points.slice(1).map((second, index) => ({ first: points[index], second, index, length: Math.abs(second.x - points[index].x) + Math.abs(second.y - points[index].y) })).filter(segment => segment.length >= 26);
    const segment = segments.sort((first, second) => second.length - first.length)[0];
    if (!segment) return null;
    return { x: (segment.first.x + segment.second.x) / 2, y: (segment.first.y + segment.second.y) / 2, angle: Math.atan2(segment.second.y - segment.first.y, segment.second.x - segment.first.x) * 180 / Math.PI };
  }

  function dragEdgeHandle(event: ReactPointerEvent, index: number) {
    if (panMode || spaceHeld.current) return;
    event.preventDefault(); event.stopPropagation(); remember(); setSelectedEdge(index); setSelected(0); setSelectedNodes([]); invalidateAnalysis();
    const wrap = (event.currentTarget.closest(".workbench-canvas-wrap") as HTMLElement)?.getBoundingClientRect();
    const move = (pointer: PointerEvent) => {
      const waypoint = { x: ((pointer.clientX - (wrap?.left ?? 0)) - pan.x) * 100 / zoom, y: ((pointer.clientY - (wrap?.top ?? 0)) - pan.y) * 100 / zoom };
      setEdges(current => current.map((edge, edgeIndex) => edgeIndex === index ? { ...edge, waypoint } : edge));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function openGroupDialog() {
    setGroupMenu(null); setNotice(""); setGroupName(""); setGroupDialog(true);
  }

  async function createGroup() {
    const name = groupName.trim();
    const ids = new Set(selectedNodes);
    const members = nodes.filter(node => ids.has(node.id) && !isGate(node));
    if (!name) { notifyError("Enter a group name."); return; }
    if (members.length < 2) { notifyError("Select at least two RBD blocks."); return; }
    const internalEdges = edges.filter(edge => ids.has(edge.from) && ids.has(edge.to));
    const orderedMembers = [...members].sort((first, second) => first.x - second.x || first.y - second.y);
    const functionalSeriesEdges = orderedMembers.slice(1).map((member, index) => ({ from: orderedMembers[index].id, to: member.id }));
    let result: RbdAnalysis;
    try {
      const memberComponents = rbdComponents(members);
      const connectedResult = await calculateRbdRemote(memberComponents, internalEdges.map(edge => ({ from: edge.from, to: edge.to })));
      result = connectedResult.configuration === "Open" ? await calculateRbdRemote(memberComponents, functionalSeriesEdges) : connectedResult;
    } catch (error) {
      notifyError(error instanceof Error ? error.message : "Group calculation failed.");
      return;
    }

    const nextNumber = groups.reduce((highest, group) => Math.max(highest, Number(group.tag.match(/\d+/)?.[0] ?? 0)), 0) + 1;
    const memberLeft = Math.min(...members.map(node => node.x));
    const memberTop = Math.min(...members.map(node => node.y));
    const definition: RbdGroup = { id: globalThis.crypto?.randomUUID?.() ?? `group-${Date.now()}`, tag: `GRP-${String(nextNumber).padStart(3, "0")}`, name, failureRate: result.failureRate, mtbf: result.mtbf, mttr: result.mttr, availability: result.availability, configuration: result.configuration, paths: result.paths, memberCount: members.length, createdAt: new Date().toISOString(), formulaVersion: "rbd-sheet-v1", members: members.map(node => ({ ...node, x: node.x - memberLeft, y: node.y - memberTop })), internalEdges: structuredClone(internalEdges) };
    const updatedGroups = [...groups, definition];
    void saveRbdGroups(updatedGroups, documentPath); setGroups(updatedGroups); remember();

    const newId = Math.max(0, ...nodes.map(node => node.id)) + 1;
    const left = Math.min(...members.map(node => node.x)), right = Math.max(...members.map(node => node.x + BLOCK_WIDTH));
    const top = Math.min(...members.map(node => node.y)), bottom = Math.max(...members.map(node => node.y + BLOCK_HEIGHT));
    const groupNode: DiagramNode = { id: newId, x: (left + right - BLOCK_WIDTH) / 2, y: (top + bottom - BLOCK_HEIGHT) / 2, type: "group", title: definition.tag, subtitle: definition.name, groupId: definition.id, failureRate: definition.failureRate, mttr: definition.mttr };
    const remaining = nodes.filter(node => !ids.has(node.id));
    const rewired: DiagramEdge[] = [];
    for (const edge of edges) {
      const fromInside = ids.has(edge.from), toInside = ids.has(edge.to);
      if (fromInside && toInside) continue;
      if (!fromInside && !toInside) { rewired.push(edge); continue; }
      const outsideId = fromInside ? edge.to : edge.from;
      const outside = nodes.find(node => node.id === outsideId); if (!outside) continue;
      const groupSide: PortSide = outside.x + BLOCK_WIDTH / 2 < groupNode.x + BLOCK_WIDTH / 2 ? "left" : "right";
      rewired.push(fromInside ? { ...edge, from: newId, fromSide: groupSide, waypoint: undefined } : { ...edge, to: newId, toSide: groupSide, waypoint: undefined });
    }
    const unique = rewired.filter((edge, index, all) => index === all.findIndex(other => (other.from === edge.from && other.to === edge.to) || (other.from === edge.to && other.to === edge.from)));
    const nextNodes = [...remaining, groupNode];
    setNodes(nextNodes); setEdges(lockRbdConnectionPorts(nextNodes, unique)); selectOnly(newId); setGroupDialog(false); invalidateAnalysis();
  }

  async function renameGroup(node: DiagramNode) {
    const group = groups.find(item => item.id === node.groupId); if (!group) return;
    const answer = await dialog.prompt({ title: "Rename group", label: "Group name", defaultValue: group.name, confirmLabel: "Rename" });
    const name = answer?.trim(); if (!name || name === group.name) return;
    const updated = groups.map(item => item.id === group.id ? { ...item, name } : item);
    void saveRbdGroups(updated, documentPath); setGroups(updated);
    setNodes(current => current.map(item => item.groupId === group.id ? { ...item, subtitle: name } : item));
    setGroupMenu(null);
  }

  function ungroupNode(node: DiagramNode) {
    const group = groups.find(item => item.id === node.groupId); if (!group?.members?.length) { notifyError("This legacy group has no saved member layout to expand."); setGroupMenu(null); return; }
    remember();
    let nextId = Math.max(0, ...nodes.map(item => item.id));
    const idMap = new Map<number, number>();
    const restored = group.members.map(member => { const id = ++nextId; idMap.set(member.id, id); return { ...member, id, x: node.x + member.x, y: node.y + member.y }; });
    const first = restored.reduce((left, item) => item.x < left.x ? item : left);
    const last = restored.reduce((right, item) => item.x > right.x ? item : right);
    const internal = (group.internalEdges ?? []).map(edge => ({ ...edge, from: idMap.get(edge.from)!, to: idMap.get(edge.to)! }));
    const external = edges.filter(edge => edge.from !== node.id && edge.to !== node.id).concat(edges.filter(edge => edge.from === node.id || edge.to === node.id).map(edge => edge.from === node.id ? { ...edge, from: last.id } : { ...edge, to: first.id }));
    const nextNodes = [...nodes.filter(item => item.id !== node.id), ...restored];
    setNodes(nextNodes); setEdges(lockRbdConnectionPorts(nextNodes, [...external, ...internal])); setSelectedNodes(restored.map(item => item.id)); setSelected(0); setGroupMenu(null); invalidateAnalysis();
  }

  function startCanvasInteraction(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button === 1 || (event.button === 0 && (panMode || spaceHeld.current))) { startPan(event); return; }
    if (event.button !== 0) return;
    if (mode !== "rbd" || (event.target as HTMLElement).closest(".workbench-node,.edge-handle,.workbench-status")) return;
    event.preventDefault(); setGroupMenu(null); setGateMenu(null); setSelectedEdge(null);
    const rect = event.currentTarget.getBoundingClientRect();
    const point = (clientX: number, clientY: number) => ({ x: ((clientX - rect.left) - pan.x) * 100 / zoom, y: ((clientY - rect.top) - pan.y) * 100 / zoom });
    const start = point(event.clientX, event.clientY);
    const move = (pointer: PointerEvent) => { if (Math.hypot(pointer.clientX - event.clientX, pointer.clientY - event.clientY) < 4) return; const current = point(pointer.clientX, pointer.clientY); setSelectionBox({ x: Math.min(start.x, current.x), y: Math.min(start.y, current.y), width: Math.abs(current.x - start.x), height: Math.abs(current.y - start.y) }); };
    const up = (pointer: PointerEvent) => {
      const current = point(pointer.clientX, pointer.clientY);
      const box = { x: Math.min(start.x, current.x), y: Math.min(start.y, current.y), width: Math.abs(current.x - start.x), height: Math.abs(current.y - start.y) };
      const picked = Math.hypot(pointer.clientX - event.clientX, pointer.clientY - event.clientY) < 4 ? [] : nodes
        .filter(node => !isGate(node))
        .filter(node => node.x >= box.x && node.x + BLOCK_WIDTH <= box.x + box.width && node.y >= box.y && node.y + BLOCK_HEIGHT <= box.y + box.height)
        .map(node => node.id);
      const additiveSelection = pointer.ctrlKey || pointer.metaKey || pointer.shiftKey;
      const nextSelection = additiveSelection ? [...new Set([...selectedNodes, ...picked])] : picked;
      setSelectedNodes(nextSelection); setSelected(nextSelection.length === 1 ? nextSelection[0] : 0); setSelectionBox(null); setGroupName("");
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest(".workbench-status")) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    let frame = 0, moved = false;
    const move = (pointer: PointerEvent) => {
      if (Math.abs(pointer.clientX - start.x) > 3 || Math.abs(pointer.clientY - start.y) > 3) moved = true;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setPan({ x: Math.round(start.panX + pointer.clientX - start.x), y: Math.round(start.panY + pointer.clientY - start.y) }));
    };
    const up = () => {
      cancelAnimationFrame(frame);
      if (moved) {
        // Swallow the synthetic click that follows a pan so nodes under the
        // pointer are not accidentally selected.
        const suppress = (click: MouseEvent) => { click.preventDefault(); click.stopPropagation(); };
        window.addEventListener("click", suppress, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener("click", suppress, { capture: true }), 0);
      }
      if (!moved && panMode) { setGroupMenu(null); setGateMenu(null); setSelectedEdge(null); setSelected(0); setSelectedNodes([]); }
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function fitView() {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    if (!nodes.length) { resetView(); return; }
    const rect = wrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const minX = Math.min(...nodes.map(node => node.x));
    const minY = Math.min(...nodes.map(node => node.y));
    const maxX = Math.max(...nodes.map(node => node.x + (isGate(node) ? 110 : BLOCK_WIDTH)));
    const maxY = Math.max(...nodes.map(node => node.y + (isGate(node) ? 110 : BLOCK_HEIGHT + 46)));
    const padding = 72;
    const width = Math.max(1, maxX - minX), height = Math.max(1, maxY - minY);
    const rawScale = Math.min((rect.width - padding * 2) / width, (rect.height - padding * 2) / height);
    const nextZoom = Math.max(MIN_CANVAS_ZOOM, Math.min(100, Math.floor((rawScale * 100) / 10) * 10));
    const scale = nextZoom / 100;
    setZoom(nextZoom);
    setPan({
      x: Math.round((rect.width - width * scale) / 2 - minX * scale),
      y: Math.round((rect.height - height * scale) / 2 - minY * scale),
    });
  }
  function resetView() { setZoom(DEFAULT_CANVAS_ZOOM); setPan({ x: 0, y: 0 }); }

  function edgePath(edge: DiagramEdge) {
    const from = nodes.find(node => node.id === edge.from), to = nodes.find(node => node.id === edge.to); if (!from || !to) return "";
    if (mode === "fta") { const start = portPoint(from, "top"), end = portPoint(to, "bottom"); if (Math.abs(start.x - end.x) < 8) return `M${start.x} ${start.y} L${end.x} ${end.y}`; const middleY = (start.y + end.y) / 2; return `M${start.x} ${start.y} V${middleY} H${end.x} V${end.y}`; }
    return routeRbdConnection(nodes, edge).path;
  }

  // RBD blocks connect left-to-right; FTA is deliberately top-to-bottom.
  const blockPorts: PortSide[] = mode === "rbd" ? ["left", "right"] : ["top", "bottom"];
  const grid = canvasGridMetrics(zoom, pan);
  const gridStyle = { "--grid-small": `${grid.small}px`, "--grid-large": `${grid.large}px`, "--grid-x": `${grid.x}px`, "--grid-y": `${grid.y}px` } as CSSProperties;
  const selectedMembers = nodes.filter(node => selectedNodes.includes(node.id));
  // Component labels are positioned beneath the block. Include that label band
  // in the group outline so a multi-selection reads as one complete component.
  const persistentSelection = selectedMembers.length > 1 ? { left: Math.min(...selectedMembers.map(node => node.x)) - 16, top: Math.min(...selectedMembers.map(node => node.y)) - 28, right: Math.max(...selectedMembers.map(node => node.x + BLOCK_WIDTH)) + 16, bottom: Math.max(...selectedMembers.map(node => node.y + BLOCK_HEIGHT + 42)) + 16 } : null;
  return <section className={`workbench ${mode}-workbench`} style={{ "--component-library-width": `${libraryWidth}px` } as CSSProperties} onClick={() => { setGateMenu(null); setGroupMenu(null); }}>
    {analysis && <ModuleKpis
      ariaLabel="Reliability block diagram calculation results"
      metrics={[
        { symbol: "λ", name: "System failure rate", value: formatRate(analysis.failureRate, rate.mode), primary: true },
        { symbol: "MTBF", name: "Mean time between failures", value: Number.isFinite(analysis.mtbf) ? Math.round(analysis.mtbf).toLocaleString() : "∞", unit: "h" },
        { symbol: "MTTR", name: "Mean time to repair", value: analysis.mttr.toFixed(2), unit: "h" },
        { symbol: "A", name: "Steady-state availability", value: `${(analysis.availability * 100).toFixed(6)}%`, primary: true },
      ]}
      action={<button type="button" className="header-kpis-action" onClick={() => setExplanationVisible(true)}>Explanation</button>}
    />}
    <header className="workbench-toolbar">
      <button className={`wb-action history-action ${panMode ? "active" : ""}`} aria-pressed={panMode} onClick={() => setPanMode(value => !value)} title={panMode ? "Pan mode is on — click to return to selection" : "Pan the canvas (or hold Space / drag with middle mouse)"}><Icons.pan/>Pan</button>
      <button className="wb-action history-action save-action" onClick={() => void saveNow()} disabled={saving} aria-busy={saving} data-action-state={saving ? "loading" : notice.startsWith("Saved") ? "success" : undefined} title={saveTarget ? `Save to ${saveTarget}` : "Save — choose a workspace location"}><Icons.save/>{saving ? "Saving…" : notice.startsWith("Saved") ? "Saved" : "Save"}</button>
      <button className="wb-action history-action" onClick={undo} title="Undo (Ctrl+Z)"><Icons.undo/>Undo</button><button className="wb-action history-action" onClick={redo} title="Redo (Ctrl+Y)"><Icons.redo/>Redo</button><span className="wb-separator"/>
      <button className="wb-action run" onClick={runAnalysis} disabled={calculating}>{calculating ? <Spinner/> : <Icons.play/>}{calculating ? "Calculating…" : "Calculate"}</button><button className="wb-action clear" onClick={() => void clearDiagram()}>Clear</button>
      <span className="wb-separator"/>
      <RateFormatToggle kind="lambda" mode={rate.mode} onToggle={rate.toggle} />
    </header>
    <ContextMenu>
    <ContextMenuTrigger asChild disabled={mode !== "rbd"}>
    <div className="workbench-body">
      <aside className="component-library">
        <div className="library-heading"><strong>Components</strong><button onClick={() => { void loadProjectRegister(documentPath).then(result => { setAssets(result.assets); setRegisterPath(result.registerPath); }); void readRbdGroups(documentPath).then(setGroups); }} title="Refresh component library">↻</button></div>
        <label className="library-search"><Icons.search/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find component or group"/></label>
        <div className="library-scroll">
          {mode === "rbd" && groups.length > 0 && <section className="group-library"><div className="library-section-title"><strong>Reusable groups</strong><span>{groups.length}</span></div><div className="group-library-scroll">{filteredGroups.map(group => <button className="library-card group-card" key={group.id} draggable onDragStart={event => beginLibraryDrag(event, { groupId: group.id }, group.name)} onDragEnd={endLibraryDrag} onClick={() => { if (!libraryDragInProgress.current) addGroup(group); }}><strong>{group.name}</strong><span className="lambda">λ: {formatRate(group.failureRate, rate.mode)} /h</span><span className="mtbf">MTBF: {Number.isFinite(group.mtbf) ? Math.round(group.mtbf).toLocaleString() : "∞"} h</span><span className="mttr">MTTR: {group.mttr.toFixed(2)} h</span><small>{group.tag} · {group.memberCount} blocks</small></button>)}</div></section>}
          <div className="library-section-title asset-section-title"><strong>Data Register</strong><span>{filteredAssets.length}</span></div>
          {filteredAssets.map(asset => <button className="library-card" key={asset.id} draggable onDragStart={event => beginLibraryDrag(event, { id: asset.id }, asset.description)} onDragEnd={endLibraryDrag} onClick={() => { if (!libraryDragInProgress.current) addAsset(asset); }}><strong>{asset.description}</strong><span className="lambda">λ: {formatRate(asset.lambda, rate.mode)} /h</span><span className="mtbf">MTBF: {asset.lambda ? Math.round(meanTimeBetweenFailures(asset.lambda)).toLocaleString() : "∞"} h</span><span className="mttr">MTTR: {asset.mttr} h</span><small>{asset.tag}</small></button>)}
        </div>
        <button className="library-resizer" type="button" aria-label="Resize component library" title="Drag to resize component library" onPointerDown={resizeLibrary}/>
      </aside>
      <div ref={canvasWrapRef} className={`workbench-canvas-wrap ${dragOver ? "drop-ready" : ""} ${panMode ? "pan-active" : ""}`} style={gridStyle} onPointerDown={startCanvasInteraction} onContextMenu={event => { if (mode === "rbd" && selectedNodes.length >= 2 && !(event.target as HTMLElement).closest(".workbench-node")) setGroupMenu({ x: event.clientX, y: event.clientY }); }} onDragEnter={event => { event.preventDefault(); setDragOver(true); }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setDragOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false); }} onDrop={drop}>
        {notice && <div className="workbench-notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        <div className="workbench-canvas" style={{ transform: `translate(${pan.x}px,${pan.y}px)` }}>
          <div className="workbench-canvas-zoom" style={{ "--canvas-zoom": zoom / 100 } as CSSProperties}>
          {mode === "rbd" && nodes.map(node => redundancyStackOffsets(node).map(offset => <span key={`stack-${node.id}-${offset}`} className="block-stack-layer" aria-hidden="true" style={{ left: node.x + offset, top: node.y + offset }}/>))}
          <svg className="connections">{edges.map((edge, index) => { const arrow = edgeArrow(edge); return <g key={`${edge.from}-${edge.to}-${index}`}><path data-export-edge="true" data-export-from={edge.from} data-export-to={edge.to} className={`diagram-edge ${selectedEdge === index ? "selected" : ""}`} d={edgePath(edge)} onPointerDown={event => { if (panMode || spaceHeld.current) return; event.preventDefault(); event.stopPropagation(); setSelectedEdge(index); setSelected(0); setSelectedNodes([]); }}/>{arrow && <polygon className="flow-arrow" points="-6,-4 6,0 -6,4" transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`}/>}</g>; })}{portDrag && <path className="connection-preview" d={`M${portDrag.start.x} ${portDrag.start.y} L${portDrag.current.x} ${portDrag.current.y}`}/>}</svg>
          {edges.map((edge, index) => {
            if (selectedEdge !== index) return null;
            const handle = edgeHandle(edge);
            return handle ? <button key={`handle-${index}`} type="button" className="edge-handle" style={{ left: handle.x, top: handle.y }} onPointerDown={event => dragEdgeHandle(event, index)} title="Drag to move the connector's middle segment" aria-label="Adjust connector bend"/> : null;
          })}
          {nodes.map(node => {
            const asset = node.assetId ? assets.find(item => item.id === node.assetId) : undefined, gate = isGate(node), metrics = nodeMetrics(node);
            return <Fragment key={node.id}>
              <div data-export-node="true" data-export-id={node.id} data-export-type={node.type} className={`workbench-node ${gate ? "logic-gate-node" : "engineering-block"} ${node.type.replaceAll(" ", "-")} ${node.n && node.r && node.n > 1 ? "koon-node" : ""} ${node.groupId && expandedGroups.includes(node.groupId) ? "group-expanded" : ""} ${selectedNodes.includes(node.id) || selected === node.id ? "selected" : ""}`} style={{ left: node.x, top: node.y }} onPointerDown={event => dragNode(event, node)} onClick={event => { event.stopPropagation(); if (event.ctrlKey || event.metaKey || event.shiftKey) return; if (!selectedNodes.includes(node.id)) selectOnly(node.id); }} onContextMenu={event => { if (mode === "fta" && gate) { event.preventDefault(); event.stopPropagation(); setGateMenu({ nodeId: node.id, x: event.clientX, y: event.clientY }); } else if (mode === "rbd") { if (!selectedNodes.includes(node.id)) selectOnly(node.id); setGroupMenu({ x: event.clientX, y: event.clientY, nodeId: node.id }); } }}>
                {blockPorts.map(side => <span key={side} className={`port ${side}`} data-port-node={node.id} data-port-side={side} onPointerDown={event => startPortDrag(event, node, side)} title="Drag to another connection point"/>)}
                {gate ? <><span className="gate-shape gate-svg"><svg viewBox="0 0 64 54" aria-label={`${gateLabel(node.type)} gate`}>{node.type === "gate and" && <path d="M32 3 C18 3 10 14 10 28 V48 H54 V28 C54 14 46 3 32 3Z"/>}{(node.type === "gate or" || node.type === "gate xor") && <><path d="M32 3 C20 13 12 27 10 47 Q32 35 54 47 C52 27 44 13 32 3Z"/>{node.type === "gate xor" && <path className="gate-detail" d="M10 52 Q32 40 54 52"/>}</>}{node.type === "gate not" && <><path d="M10 48 H54 L32 13Z"/><circle cx="32" cy="7" r="4"/></>}</svg><b>{gateLabel(node.type)}</b></span></> : node.groupId ? <><strong className="part-number">{node.subtitle}</strong><div className="expanded-group-members">{groups.find(group => group.id === node.groupId)?.members?.map(member => <span key={member.id}>{member.subtitle || member.title}</span>) ?? <span>Member details unavailable</span>}</div></> : <><strong className="part-number">{asset?.tag ?? node.title}</strong>{node.n && node.r && node.n > 1 && <span className="koon-badge" title={`${node.r} of ${node.n} channels required`}>{node.r}oo{node.n}</span>}<div className="block-values"><span><b>λ</b>{formatRate(metrics.failureRate, rate.mode)} /h</span><span><b>MTBF</b>{metrics.failureRate ? Math.round(meanTimeBetweenFailures(metrics.failureRate)).toLocaleString() : "∞"} h</span><span><b>MTTR</b>{metrics.mttr.toFixed(2)} h</span></div><small className="component-name">{asset?.description ?? node.subtitle}</small></>}
              </div>
            </Fragment>;
          })}
          {selectionBox && <div
            className="selection-marquee"
            style={{ left: selectionBox.x, top: selectionBox.y, width: selectionBox.width, height: selectionBox.height }}
          />}
          {persistentSelection && <div className="selection-region" style={{ left: persistentSelection.left, top: persistentSelection.top, width: persistentSelection.right - persistentSelection.left, height: persistentSelection.bottom - persistentSelection.top }}><b><span>{selectedMembers.length} blocks selected</span><small>Ctrl-click to add or remove</small></b></div>}
          </div>
        </div>
        <footer className="workbench-status zoom-only" aria-label="Canvas zoom"><div className="zoom-control"><button type="button" onClick={() => setZoom(Math.max(MIN_CANVAS_ZOOM, zoom - 10))} aria-label="Zoom out">−</button><input aria-label="Zoom level" type="range" min={MIN_CANVAS_ZOOM} max={MAX_CANVAS_ZOOM} step="10" value={zoom} onChange={event => setZoom(Number(event.target.value))}/><button type="button" onClick={() => setZoom(Math.min(MAX_CANVAS_ZOOM, zoom + 10))} aria-label="Zoom in">+</button><b>{zoom}%</b><span className="zoom-divider"/><button type="button" className="zoom-text-button" onClick={fitView} title="Fit all nodes in view">Fit</button><button type="button" className="zoom-text-button" onClick={resetView} title="Reset zoom to 100%">100%</button></div></footer>
      </div>
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent>
      {(() => { const node = nodes.find(item => item.id === groupMenu?.nodeId); return node?.groupId ? <><ContextMenuLabel>{node.subtitle}</ContextMenuLabel><ContextMenuSeparator/><ContextMenuItem onSelect={() => ungroupNode(node)}>Expand to original layout</ContextMenuItem><ContextMenuItem onSelect={() => renameGroup(node)}>Rename group</ContextMenuItem><ContextMenuSeparator/><ContextMenuItem onSelect={() => ungroupNode(node)}>Ungroup instance</ContextMenuItem></> : <><ContextMenuLabel>{selectedNodes.length > 1 ? `${selectedNodes.length} blocks selected` : "Block actions"}</ContextMenuLabel><ContextMenuSeparator/>{node && <ContextMenuItem onSelect={() => configureRedundancy(node)}>Configure R-out-of-N</ContextMenuItem>}<ContextMenuItem disabled={selectedNodes.length < 2} onSelect={openGroupDialog}>Group selected blocks</ContextMenuItem><ContextMenuItem onSelect={() => { setSelectedNodes([]); setSelected(0); }}>Clear selection</ContextMenuItem></>; })()}
    </ContextMenuContent>
    </ContextMenu>
    {explanationVisible && analysis && <div className="gate-dialog-backdrop" role="dialog" aria-modal="true" onPointerDown={event => { if (event.target === event.currentTarget) setExplanationVisible(false); }}><section className="gate-dialog explanation-dialog"><span>RBD CALCULATION EXPLANATION</span><h2>{analysis.configuration} reduction</h2><div className="explanation-blocks">{nodes.filter(node => !isGate(node)).map(node => <article key={node.id}><b>{node.title}</b><small>{node.subtitle}</small></article>)}</div><ol className="calculation-steps">{edges.map((edge, index) => { const from = nodes.find(node => node.id === edge.from); const to = nodes.find(node => node.id === edge.to); return from && to ? <li key={`${edge.from}-${edge.to}-${index}`}><b>{from.title} → {to.title}</b><span>Reduce this connected pair using the {analysis.configuration.toLowerCase()} relationship.</span></li> : null; })}</ol><p>The reduced equivalent is λ = {formatRate(analysis.failureRate, rate.mode)}/h, MTBF = {Number.isFinite(analysis.mtbf) ? `${Math.round(analysis.mtbf).toLocaleString()} h` : "—"}, MTTR = {analysis.mttr.toFixed(2)} h and availability = {(analysis.availability * 100).toFixed(6)}%.</p><code>{analysis.formula}</code><button className="group-create" onClick={() => setExplanationVisible(false)}>Close</button></section></div>}
    {pendingGate && <div className="gate-dialog-backdrop" role="dialog" aria-modal="true"><section className="gate-dialog"><span>FAULT-TREE CONNECTION</span><h2>Select logic gate</h2><p>The selected symbol will be inserted between the two component events.</p><div><button onClick={() => confirmGate("gate and")}>AND</button><button onClick={() => confirmGate("gate or")}>OR</button><button onClick={() => confirmGate("gate xor")}>XOR</button><button onClick={() => confirmGate("gate not")}>NOT</button></div><button className="gate-direct" onClick={() => confirmGate("direct")}>Direct / end-event connection</button><button className="gate-cancel" onClick={() => setPendingGate(null)}>Cancel</button></section></div>}
    {gateMenu && <div className="gate-change-menu" style={{ left: gateMenu.x, top: gateMenu.y }} onClick={event => event.stopPropagation()}><strong>Change gate</strong>{(["gate and", "gate or", "gate xor", "gate not"] as GateType[]).map(type => <button key={type} onClick={() => changeGate(gateMenu.nodeId, type)}><span className={`mini-gate ${type.replace("gate ", "")}`}/>{gateLabel(type)}</button>)}</div>}
    {groupDialog && <div className="gate-dialog-backdrop" role="dialog" aria-modal="true" onPointerDown={event => { if (event.target === event.currentTarget) setGroupDialog(false); }}><section className="gate-dialog group-dialog"><span>REUSABLE RBD SUBSYSTEM</span><h2>Name this group</h2><p>The {selectedNodes.length} selected blocks and their internal connections will be calculated as one equivalent reliability block. External connections will stay attached.</p><label>Group name<input autoFocus value={groupName} maxLength={80} onChange={event => { setGroupName(event.target.value); }} onKeyDown={event => { if (event.key === "Enter") createGroup(); if (event.key === "Escape") setGroupDialog(false); }} placeholder="e.g. Traction power subsystem"/></label><div className="group-dialog-actions"><button className="group-cancel" onClick={() => setGroupDialog(false)}>Cancel</button><button className="group-create" onClick={createGroup}>Create group</button></div></section></div>}
    <SaveDialog open={saveOpen} kind={mode} defaultFolder={saveFolder} defaultName={saveName} data={{ nodes, edges }} onClose={() => setSaveOpen(false)} onSaved={handleSaved}/>
  </section>;
}
