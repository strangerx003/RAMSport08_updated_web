"use client";

import { apiFetch } from "@/lib/api-client";

import { DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent, type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { canvasGridMetrics, DEFAULT_CANVAS_ZOOM, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM, zoomCanvasAtPointer } from "@/engine/canvas-zoom";
import { ftaPortPoint as point, routeFtaConnection } from "@/engine/rbd-routing";
import { componentAvailability, meanTimeBetweenFailures, type FtaGateType } from "@/lib/analysis-types";
import { Icons } from "@/lib/icons";
import { Spinner } from "@/components/ui/spinner";
import { Asset, DiagramEdge, DiagramNode, DiagramState, REGISTER_UPDATED_EVENT, flushDiagramSaves, isDiagramState, queueDiagramSave, readAssets, readDiagram, starterAssets } from "@/data/workspace";
import { loadDocument, queueDocumentSave, saveDocument } from "@/services/documents/client";
import { readSaveLocations } from "@/services/documents/save-locations";
import { loadProjectRegister } from "@/services/documents/project-register";
import { useAppDialog } from "@/components/ui/app-dialog";
import { notifyError } from "@/lib/notify";
import { ModuleKpis } from "@/components/layout/header-kpis";
import { formatRate, type RateDisplayMode } from "@/lib/rate-format";
import { RateFormatToggle, useRateDisplay } from "@/components/ui/rate-format-toggle";
import type { ExportRow } from "@/components/reporting/ExportDialog";
import SaveDialog from "@/components/documents/SaveDialog";

type PortSide = "top" | "bottom";
type GateType = FtaGateType;
type EventType = "event top" | "event intermediate" | "event basic";
type Analysis = { probability: number; formula: string; topEvent: string; failureRate: number; mtbf: number; mttr: number; availability: number; cutSets: string[][]; cutSetsSupported: boolean } | null;

const EMPTY: DiagramState = { nodes: [], edges: [] };
const EVENT_WIDTH = 196;
const EVENT_HEIGHT = 108;
const GATE_WIDTH = 54;
const GATE_HEIGHT = 60;

function isGate(node?: DiagramNode) { return Boolean(node?.type.startsWith("gate ")); }
function gateLabel(type: string) { return type.replace("gate ", "").toUpperCase(); }
/**
 * Every FTA item has one output: an event feeds one parent and a gate output
 * feeds one block above it. Older saves or imports could carry two connectors
 * from the same gate output; keep the first and drop the duplicates so the
 * loaded tree, its rendering and the saved file all obey the single-output rule.
 */
function uniqueOutputEdges(edges: DiagramEdge[]): DiagramEdge[] {
  const used = new Set<number>();
  return edges.filter(edge => {
    if (used.has(edge.from)) return false;
    used.add(edge.from);
    return true;
  });
}
function formatProbability(value: number) { return value === 0 ? "0" : value >= 0.001 ? value.toFixed(6).replace(/0+$/, "").replace(/\.$/, "") : value.toExponential(3); }

function GateGraphic({ type, id, probability, calculated = false }: { type: string; id: string; probability?: number; calculated?: boolean }) {
  const kind = type.replace("gate ", "");
  return <span className={`fta-gate-graphic${calculated ? " standard-symbol" : ""}`}><svg viewBox="0 0 64 54" aria-label={`${gateLabel(type)} gate`}>
    {kind === "and" && <path d="M32 3 C18 3 10 14 10 28 V48 H54 V28 C54 14 46 3 32 3Z"/>}
    {(kind === "or" || kind === "xor") && <><path d="M32 3 C20 13 12 27 10 47 Q32 35 54 47 C52 27 44 13 32 3Z"/>{kind === "xor" && <path className="gate-detail" d="M10 52 Q32 40 54 52"/>}</>}
    {kind === "not" && <><path d="M10 48 H54 L32 13Z"/><circle cx="32" cy="7" r="4"/></>}
  </svg><b>{calculated ? gateLabel(type) : id}</b><small>{calculated && probability !== undefined ? `Q = ${formatProbability(probability)}` : gateLabel(type)}</small></span>;
}

function StandardEventGraphic({ type, title, description, repeated, probability }: { type: EventType; title: string; description: string; repeated: boolean; probability: number }) {
  const basic = type === "event basic";
  const label = basic ? (repeated ? "BASIC + REP" : "BASIC") : type === "event top" ? "TOP EVENT" : "INTERMEDIATE";
  return <span className={`fta-standard-event ${type.replaceAll(" ", "-")}`}>
    <strong title={description}>{description}</strong>
    <svg viewBox="0 0 196 72" role="img" aria-label={`${label}: ${title}`}>
      {basic ? <circle cx="98" cy="36" r="31"/> : <rect x="20" y="5" width="156" height="62" rx="2"/>}
      <rect className="symbol-label-band" x="38" y="25" width="120" height="20" rx="1"/>
      <text x="98" y="39">Q = {formatProbability(probability)}</text>
      {repeated && <><rect className="repeat-mark" x="154" y="5" width="17" height="17"/><text className="repeat-text" x="162.5" y="18">R</text></>}
    </svg>
    <small>{title} · {label}</small>
  </span>;
}

function reportRows(nodes: DiagramNode[], edges: DiagramEdge[], assets: Asset[], rateMode: RateDisplayMode = "scientific"): ExportRow[] {
  return [...nodes].sort((first, second) => first.y - second.y || first.x - second.x).map(node => {
    const asset = assets.find(item => item.id === node.assetId);
    const lambda = asset?.lambda ?? node.failureRate ?? 0;
    const parent = nodes.find(item => edges.some(edge => edge.from === node.id && edge.to === item.id));
    const isLogicGate = isGate(node);
    const role = node.type === "event top" ? "Top event" : node.type === "event intermediate" ? "Intermediate event" : node.type === "event basic" ? "Basic event" : "Logic gate";
    const eventId = isLogicGate ? `G-${node.id}` : (asset?.tag ?? node.title ?? `E-${node.id}`);
    return {
      eventId,
      event: asset?.description ?? node.title ?? node.subtitle ?? role,
      role,
      logic: isLogicGate ? `${gateLabel(node.type)} logic` : parent && isGate(parent) ? `Input to ${gateLabel(parent.type)} (${`G-${parent.id}`})` : role === "Top event" ? "Tree output" : "Linked event",
      lambda: !isLogicGate && lambda ? formatRate(lambda, rateMode) : "—",
    };
  });
}

export default function FTAEditor({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void }) {
  const dialog = useAppDialog();
  const rate = useRateDisplay("lambda");
  const [nodes, setNodes] = useState<DiagramNode[]>([]);
  const [edges, setEdges] = useState<DiagramEdge[]>([]);
  const [assets, setAssets] = useState<Asset[]>(starterAssets);
  const [registerPath, setRegisterPath] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [zoom, setZoom] = useState(DEFAULT_CANVAS_ZOOM);
  const [search, setSearch] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const hydratedPath = useRef<string | null>(null);
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [libraryWidth, setLibraryWidth] = useState(220);
  const [analysis, setAnalysis] = useState<Analysis>(null);
  const [calculating, setCalculating] = useState(false);
  const [resultVisible, setResultVisible] = useState(false);
  const [paneOpen, setPaneOpen] = useState(true);
  const [explanationVisible, setExplanationVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [selectedEdge, setSelectedEdge] = useState<number | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [portDrag, setPortDrag] = useState<{ from: number; start: { x: number; y: number }; current: { x: number; y: number } } | null>(null);
  const [pendingGate, setPendingGate] = useState<{ from: number; to: number; demote?: boolean } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ nodeId: number; x: number; y: number } | null>(null);
  const undoStack = useRef<DiagramState[]>([]);
  const redoStack = useRef<DiagramState[]>([]);
  const latest = useRef<DiagramState>(EMPTY);
  const libraryDragInProgress = useRef(false);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const spaceHeld = useRef(false);
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  // Wheel zooming uses a non-passive listener on the canvas so the browser
  // never turns Ctrl+wheel into page zoom or scrolls a parent container.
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
        loadProjectRegister(documentPath).catch(() => null),
      ]);
      const documentPromise = documentPath ? loadDocument(documentPath) : null;
      const saved = await readDiagram("fta", EMPTY, documentPath);
      if (!active) return;
      const savedEdges = uniqueOutputEdges(saved.edges);
      latest.current = { nodes: saved.nodes, edges: savedEdges };
      setNodes(saved.nodes);
      setEdges(savedEdges);
      setSelected(0);

      // The component library always originates from the project Data Register.
      const [snapshotAssets, projectRegister] = await libraryPromise;
      if (!active) return;
      setAssets(projectRegister?.assets ?? snapshotAssets);
      setRegisterPath(projectRegister?.registerPath ?? null);

      if (!documentPath) {
        hydratedPath.current = "";
        setHydrated(true);
        // Resume the file this account saved into last from the server.
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations.fta;
        if (typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isDiagramState(remote)) return;
        const remoteEdges = uniqueOutputEdges(remote.edges);
        latest.current = { nodes: remote.nodes, edges: remoteEdges };
        setNodes(remote.nodes);
        setEdges(remoteEdges);
        setSelected(0);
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
          const remoteEdges = uniqueOutputEdges(remote.edges);
          latest.current = { nodes: remote.nodes, edges: remoteEdges };
          setNodes(remote.nodes);
          setEdges(remoteEdges);
          setSelected(0);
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
    window.addEventListener(REGISTER_UPDATED_EVENT, refresh);
    return () => { active = false; window.removeEventListener(REGISTER_UPDATED_EVENT, refresh); };
  }, [documentPath]);

  useEffect(() => {
    latest.current = { nodes, edges };
    if (hydrated && (!saveTarget || hydratedPath.current === saveTarget)) {
      queueDiagramSave("fta", { nodes, edges }, saveTarget ?? undefined);
      if (saveTarget) queueDocumentSave(saveTarget, { nodes, edges });
      onReportChange?.(reportRows(nodes, edges, assets, rate.mode));
    }
  }, [nodes, edges, assets, hydrated, saveTarget, onReportChange, rate.mode]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement).tagName;
      if (event.ctrlKey && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); }
      if (event.ctrlKey && event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void saveNow(); }
      if (event.key === "Delete" && !["INPUT", "SELECT", "TEXTAREA"].includes(tag)) selectedEdge !== null ? removeSelectedEdge() : selected && removeSelected();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const filteredAssets = useMemo(() => assets.filter(asset => `${asset.tag} ${asset.description} ${asset.system}`.toLowerCase().includes(search.toLowerCase())), [assets, search]);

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

  async function clearTree() {
    if (nodes.length && !(await dialog.confirm({
      title: "Clear the complete fault tree.",
      message: "Every event, gate and connection on the canvas will be removed. The saved file is updated on the next save.",
      confirmLabel: "Clear fault tree",
      tone: "danger",
    }))) return;
    remember(); setNodes([]); setEdges([]); setSelected(0); invalidateAnalysis();
  }

  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  const saveName = saveTarget?.split("/").pop() || "Untitled FTA";

  function remember() {
    undoStack.current.push(structuredClone(latest.current));
    if (undoStack.current.length > 60) undoStack.current.shift();
    redoStack.current = [];
  }
  function restore(state: DiagramState) { setNodes(state.nodes); setEdges(uniqueOutputEdges(state.edges)); setSelected(0); setSelectedEdge(null); setAnalysis(null); setResultVisible(false); }
  function undo() { const state = undoStack.current.pop(); if (!state) return; redoStack.current.push(structuredClone(latest.current)); restore(state); }
  function redo() { const state = redoStack.current.pop(); if (!state) return; undoStack.current.push(structuredClone(latest.current)); restore(state); }
  function invalidateAnalysis() { setAnalysis(null); setResultVisible(false); }

  function nodeSize(node: DiagramNode) { return isGate(node) ? { width: GATE_WIDTH, height: GATE_HEIGHT } : { width: EVENT_WIDTH, height: EVENT_HEIGHT }; }
  function separateOverlappingNode(nodes: DiagramNode[], id: number) {
    const moving = nodes.find(node => node.id === id);
    if (!moving) return nodes;
    const size = nodeSize(moving);
    let candidate = { ...moving };
    const overlaps = (other: DiagramNode) => {
      if (other.id === id) return false;
      const otherSize = nodeSize(other);
      return candidate.x < other.x + otherSize.width + 12 && candidate.x + size.width + 12 > other.x
        && candidate.y < other.y + otherSize.height + (isGate(other) ? 12 : 54) && candidate.y + size.height + (isGate(candidate) ? 12 : 54) > other.y;
    };
    while (nodes.some(overlaps)) candidate = { ...candidate, y: candidate.y + size.height + 54 };
    return nodes.map(node => node.id === id ? candidate : node);
  }
  function nextPosition() {
    const index = nodes.filter(node => !isGate(node)).length;
    // The top event owns the first slot at the root; causes are placed in rows
    // underneath it so the tree reads downwards instead of lying flat.
    if (index === 0) return { x: 340, y: 50 };
    const slot = index - 1;
    return { x: 300 + (slot % 2) * 260, y: 330 + Math.floor(slot / 2) * 175 };
  }
  function addAsset(asset: Asset, position?: { x: number; y: number }, select = true) {
    remember();
    const id = Math.max(0, ...nodes.map(node => node.id)) + 1;
    // The first event of a new tree is the top event; everything added after it
    // is a basic event until the analyst places it under a gate.
    const type: EventType = nodes.some(node => !isGate(node)) ? "event basic" : "event top";
    setNodes(current => separateOverlappingNode([...current, { id, ...(position ?? nextPosition()), type, title: asset.tag, subtitle: asset.description, assetId: asset.id }], id));
    if (select) { setSelected(id); setSelectedEdge(null); } else { setSelected(0); setSelectedEdge(null); }
    invalidateAnalysis();
  }
  function beginLibraryDrag(event: ReactDragEvent<HTMLButtonElement>, asset: Asset) {
    libraryDragInProgress.current = true;
    const payload = JSON.stringify({ id: asset.id });
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-ramsport", payload);
    event.dataTransfer.setData("text/plain", payload);
    const preview = document.createElement("div");
    preview.textContent = asset.description;
    preview.style.cssText = "position:fixed;left:-10000px;top:-10000px;width:156px;padding:9px 11px;border:1px solid #16678d;border-left:4px solid #126496;border-radius:6px;background:#fff;color:#173752;font:700 11px Segoe UI,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none";
    document.body.append(preview);
    event.dataTransfer.setDragImage(preview, 16, 16);
    window.setTimeout(() => preview.remove(), 0);
  }
  // Suppress the source card's deferred click after a completed drag-and-drop.
  // The placed FTA event remains unselected until the analyst explicitly clicks it.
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
      const { id } = JSON.parse(payload) as { id?: string };
      const asset = assets.find(item => item.id === id);
      const rect = event.currentTarget.getBoundingClientRect();
      if (asset) addAsset(asset, { x: ((event.clientX - rect.left) - pan.x) * 100 / zoom - EVENT_WIDTH / 2, y: ((event.clientY - rect.top) - pan.y) * 100 / zoom - EVENT_HEIGHT / 2 }, false);
      else notifyError("That item is not available in the Data Register.");
    } catch { notifyError("The dropped item could not be added.", "Drag a component from the Data Register and try again."); }
  }

  function dragNode(event: ReactPointerEvent, node: DiagramNode) {
    if ((event.target as HTMLElement).closest(".port")) return;
    if (panMode || spaceHeld.current) return;
    if (event.button !== 0) return;
    event.preventDefault(); remember(); setSelected(node.id); setSelectedEdge(null); setContextMenu(null); invalidateAnalysis();
    const start = { x: event.clientX, y: event.clientY, nodeX: node.x, nodeY: node.y };
    const move = (pointer: PointerEvent) => setNodes(current => current.map(item => item.id === node.id ? { ...item, x: start.nodeX + (pointer.clientX - start.x) * 100 / zoom, y: start.nodeY + (pointer.clientY - start.y) * 100 / zoom } : item));
    const up = () => {
      setNodes(current => {
        const moved = current.find(item => item.id === node.id);
        if (!moved) return current;
        const movedSize = nodeSize(moved);
        const overlap = current.find(item => {
          if (item.id === moved.id) return false;
          const size = nodeSize(item);
          return moved.x < item.x + size.width + 18 && moved.x + movedSize.width + 18 > item.x
            && moved.y < item.y + size.height + 18 && moved.y + movedSize.height + 18 > item.y;
        });
        if (!overlap) return current;
        setNotice(`"${moved.title}" was moved clear of "${overlap.title}" so symbols and connectors remain readable.`);
        const overlapSize = nodeSize(overlap);
        return current.map(item => item.id === moved.id ? { ...item, x: overlap.x + overlapSize.width + 36 } : item);
      });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function startPortDrag(event: ReactPointerEvent, node: DiagramNode, side: PortSide) {
    if (panMode || spaceHeld.current) return;
    event.preventDefault(); event.stopPropagation(); setSelected(node.id);
    const rect = (event.currentTarget.closest(".workbench-canvas-wrap") as HTMLElement)?.getBoundingClientRect();
    const cursor = (x: number, y: number) => ({ x: ((x - (rect?.left ?? 0)) - pan.x) * 100 / zoom, y: ((y - (rect?.top ?? 0)) - pan.y) * 100 / zoom });
    setPortDrag({ from: node.id, start: point(node, side), current: cursor(event.clientX, event.clientY) });
    const move = (pointer: PointerEvent) => setPortDrag(current => current ? { ...current, current: cursor(pointer.clientX, pointer.clientY) } : null);
    const up = (pointer: PointerEvent) => {
      const target = document.elementFromPoint(pointer.clientX, pointer.clientY)?.closest<HTMLElement>("[data-port-node]");
      const targetId = Number(target?.dataset.portNode);
      const targetSide = target?.dataset.portSide as PortSide | undefined;
      if (targetId && targetSide && targetId !== node.id) connect(node.id, side, targetId, targetSide);
      else notifyError("Connection not created.", "Release the line on the top dot of a cause or the bottom dot of the gate above it.");
      setPortDrag(null);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }

  function addEdge(from: number, to: number) {
    if (edges.some(edge => edge.from === from && edge.to === to)) { notifyError("These items are already connected."); return; }
    const existing = edges.find(edge => edge.from === from);
    if (existing) {
      const source = nodes.find(node => node.id === from), currentParent = nodes.find(node => node.id === existing.to), nextParent = nodes.find(node => node.id === to);
      const kind = isGate(source) ? "A gate output" : `"${source?.title ?? "This item"}"`;
      notifyError(
        `${kind} can connect to only one block.`,
        `It is already connected to "${currentParent?.title ?? existing.to}"${nextParent && nextParent.id !== existing.to ? `; remove that connection before connecting it to "${nextParent.title}"` : ""}.`,
      );
      return;
    }
    remember(); setEdges(current => [...current, { from, to, style: "elbow" }]); setNotice(""); invalidateAnalysis();
  }
  function parentOf(id: number) { return edges.find(edge => edge.from === id)?.to; }
  function isAncestor(candidate: number, nodeId: number) {
    // Walk from `nodeId` up through parents; if we meet `candidate` the new
    // connection would close a loop and is not a tree.
    const seen = new Set<number>();
    let current: number | undefined = nodeId;
    while (current !== undefined && !seen.has(current)) {
      if (current === candidate) return true;
      seen.add(current);
      current = parentOf(current);
    }
    return false;
  }
  /**
   * Connect two nodes the way IEC 61025 defines a fault tree: the child leaves
   * from its top dot and enters the bottom dot of its parent. Direction comes
   * from the two ports, never from which block happens to be higher on screen.
   * A node has at most one parent; an event has at most one input gate; the top
   * event has no parent; and no connection may close a loop. Event type is
   * inferred from the resulting structure rather than guessed before wiring.
   */
  function connect(firstId: number, firstSide: PortSide, secondId: number, secondSide: PortSide) {
    const first = nodes.find(node => node.id === firstId), second = nodes.find(node => node.id === secondId);
    if (!first || !second) { notifyError("Connection not created because one of the selected items is no longer available."); return; }
    let child: DiagramNode, parent: DiagramNode;
    if (firstSide === "top" && secondSide === "bottom") { child = first; parent = second; }
    else if (firstSide === "bottom" && secondSide === "top") { child = second; parent = first; }
    else {
      notifyError("Connect the top dot of a cause to the bottom dot of the gate or event above it.");
      return;
    }
    if (parentOf(child.id) !== undefined) {
      const existingParent = nodes.find(node => node.id === parentOf(child.id));
      if (isGate(child)) {
        notifyError("A gate output can connect to only one block.", `"${child.title}" already connects to "${existingParent?.title ?? parentOf(child.id)}"; remove that connection before connecting the gate output elsewhere.`);
      } else {
        notifyError(`"${child.title}" already has a parent. In a fault tree every event or gate has exactly one parent; remove the existing connection first.`);
      }
      return;
    }
    if (isAncestor(child.id, parent.id)) { notifyError("Connection not created: it would close a loop in the fault tree."); return; }
    if (edges.some(edge => edge.from === child.id && edge.to === parent.id)) { notifyError("These items are already connected."); return; }
    if (!isGate(parent)) {
      if (edges.some(edge => edge.to === parent.id)) { notifyError(`"${parent.title}" already has the gate that produces it. An event has exactly one gate beneath it.`); return; }
      if (!isGate(child)) { setPendingGate({ from: child.id, to: parent.id, demote: child.type === "event top" }); return; }
    }
    // A top event is only the top because nothing produces it yet. Once it is
    // connected beneath another node it becomes an intermediate event and the
    // node above it becomes the tree's top event.
    addEdge(child.id, parent.id);
    setNodes(current => current.map(node => {
      if (!isGate(parent) && node.id === parent.id) return { ...node, type: parentOf(parent.id) === undefined ? "event top" : "event intermediate" };
      if (node.id === child.id && !isGate(child)) return { ...node, type: edges.some(edge => edge.to === child.id) ? "event intermediate" : "event basic" };
      if (!isGate(parent) && parentOf(parent.id) === undefined && node.type === "event top" && node.id !== parent.id) return { ...node, type: edges.some(edge => edge.to === node.id) ? "event intermediate" : "event basic" };
      return node;
    }));
    // Event roles are inferred silently from the completed tree structure.
  }

  function connectTopLevelItems() {
    const roots = nodes.filter(node => !edges.some(edge => edge.from === node.id));
    const top = roots.find(node => node.type === "event top") ?? roots.find(node => !isGate(node));
    const causes = roots.filter(node => node.id !== top?.id);
    if (!top || !causes.length || isGate(top)) return;
    remember();
    const id = Math.max(0, ...nodes.map(node => node.id)) + 1;
    const gate: DiagramNode = {
      id,
      x: top.x + (EVENT_WIDTH - GATE_WIDTH) / 2,
      y: top.y + EVENT_HEIGHT + 72,
      type: "gate or",
      title: "OR",
      subtitle: "Logic gate",
    };
    setNodes(current => [
      ...current.map(node => node.id !== top.id && node.type === "event top" ? { ...node, type: "event basic" as EventType } : node),
      gate,
    ]);
    setEdges(current => [
      ...current,
      ...causes.map(cause => ({ from: cause.id, to: id, style: "elbow" as const })),
      { from: id, to: top.id, style: "elbow" as const },
    ]);
    setSelected(id);
    setNotice("");
    invalidateAnalysis();
  }
  function confirmGate(type: GateType) {
    if (!pendingGate) return;
    const source = nodes.find(node => node.id === pendingGate.from), target = nodes.find(node => node.id === pendingGate.to);
    if (!source || !target) { setPendingGate(null); notifyError("The gate could not be created because the selected events are no longer available."); return; }
    remember();
    const id = Math.max(0, ...nodes.map(node => node.id)) + 1;
    // The gate sits on the branch between the parent (the event it produces)
    // and the child cause, never on top of either block.
    const upper = source.y < target.y ? source : target;
    const lower = source.y < target.y ? target : source;
    const gate: DiagramNode = {
      id,
      x: (source.x + target.x) / 2 + (EVENT_WIDTH - GATE_WIDTH) / 2,
      y: (upper.y + (isGate(upper) ? GATE_HEIGHT : EVENT_HEIGHT) + lower.y) / 2 - GATE_HEIGHT / 2,
      type, title: gateLabel(type), subtitle: "Logic gate",
    };
    const targetBecomesTop = parentOf(target.id) === undefined;
    setNodes(current => [...current, gate].map(node => {
      if (node.id === target.id) return { ...node, type: targetBecomesTop ? "event top" : "event intermediate" };
      if (node.id === source.id && !isGate(source)) return { ...node, type: edges.some(edge => edge.to === source.id) ? "event intermediate" : "event basic" };
      if (targetBecomesTop && node.type === "event top" && node.id !== target.id) return { ...node, type: edges.some(edge => edge.to === node.id) ? "event intermediate" : "event basic" };
      return node;
    }));
    setEdges(current => [...current, { from: source.id, to: id, style: "elbow" }, { from: id, to: target.id, style: "elbow" }]);
    setSelected(id); setPendingGate(null); setNotice(""); invalidateAnalysis();
  }
  function changeGate(nodeId: number, type: GateType) { remember(); setNodes(current => current.map(node => node.id === nodeId ? { ...node, type, title: gateLabel(type) } : node)); setContextMenu(null); invalidateAnalysis(); }
  function changeEvent(nodeId: number, type: EventType) {
    remember();
    setNodes(current => current.map(node => {
      if (type === "event top" && node.type === "event top" && node.id !== nodeId) return { ...node, type: "event intermediate" };
      return node.id === nodeId ? { ...node, type } : node;
    }));
    // A top event is the root, so making an event the top event detaches it
    // from any parent it had before.
    if (type === "event top") setEdges(current => current.filter(edge => edge.from !== nodeId));
    setContextMenu(null); invalidateAnalysis();
  }
  function removeSelected() { if (!selected) return; remember(); setNodes(current => current.filter(node => node.id !== selected)); setEdges(current => current.filter(edge => edge.from !== selected && edge.to !== selected)); setSelected(0); invalidateAnalysis(); }
  function removeSelectedEdge() { if (selectedEdge === null) return; remember(); setEdges(current => current.filter((_, index) => index !== selectedEdge)); setSelectedEdge(null); invalidateAnalysis(); }

  function edgeHandle(edge: DiagramEdge) {
    if (edge.waypoint) return edge.waypoint;
    const source = nodes.find(node => node.id === edge.from), target = nodes.find(node => node.id === edge.to);
    if (!source || !target) return { x: 0, y: 0 };
    const start = point(source, "top"), end = point(target, "bottom");
    return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  }
  function dragEdgeHandle(event: ReactPointerEvent, index: number) {
    if (panMode || spaceHeld.current) return;
    event.preventDefault(); event.stopPropagation(); remember(); setSelectedEdge(index); setSelected(0); invalidateAnalysis();
    const wrap = (event.currentTarget.closest(".workbench-canvas-wrap") as HTMLElement)?.getBoundingClientRect();
    const move = (pointer: PointerEvent) => {
      const waypoint = { x: ((pointer.clientX - (wrap?.left ?? 0)) - pan.x) * 100 / zoom, y: ((pointer.clientY - (wrap?.top ?? 0)) - pan.y) * 100 / zoom };
      setEdges(current => current.map((edge, edgeIndex) => edgeIndex === index ? { ...edge, waypoint } : edge));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest(".workbench-status")) return;
    if (!(event.button === 1 || (event.button === 0 && (panMode || spaceHeld.current)))) return;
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
    const bounds = nodes.map(node => { const size = nodeSize(node); return { minX: node.x, minY: node.y, maxX: node.x + size.width, maxY: node.y + size.height + (isGate(node) ? 0 : 42) }; });
    const minX = Math.min(...bounds.map(item => item.minX));
    const minY = Math.min(...bounds.map(item => item.minY));
    const maxX = Math.max(...bounds.map(item => item.maxX));
    const maxY = Math.max(...bounds.map(item => item.maxY));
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
    return edgePoints(edge).map((item, index) => `${index ? "L" : "M"}${item.x} ${item.y}`).join(" ");
  }

  function edgePoints(edge: DiagramEdge) {
    // Fault-tree causes leave through the top dot and enter their parent's
    // bottom dot. The routing engine keeps the line straight inside the
    // drafting cone and routes it clear of every other block.
    return routeFtaConnection(nodes, edge).points;
  }

  function edgeArrow(edge: DiagramEdge) {
    const points = edgePoints(edge);
    if (!Array.isArray(points) || points.length < 2) return null;
    const candidates = points.slice(1).map((second, index) => ({ first: points[index], second, index, length: Math.abs(second.x - points[index].x) + Math.abs(second.y - points[index].y) })).filter(segment => segment.length >= 24 && segment.index > 0 && segment.index < points.length - 2);
    const segments = candidates.length ? candidates : points.slice(1).map((second, index) => ({ first: points[index], second, index, length: Math.abs(second.x - points[index].x) + Math.abs(second.y - points[index].y) })).filter(segment => segment.length >= 24);
    const segment = segments.sort((first, second) => second.length - first.length)[0];
    if (!segment) return null;
    return { x: (segment.first.x + segment.second.x) / 2, y: (segment.first.y + segment.second.y) / 2, angle: Math.atan2(segment.second.y - segment.first.y, segment.second.x - segment.first.x) * 180 / Math.PI };
  }

  /**
   * IEC 61025 structure checks. A fault tree has exactly one top event, every
   * other event and gate has exactly one parent, every developed event is
   * produced by one gate, and no branch may loop back.
   */
  function checkTree(): { top: DiagramNode | null; errors: string[]; promote: boolean } {
    const eventNodes = nodes.filter(node => !isGate(node));
    if (!eventNodes.length) return { top: null, errors: ["Add at least one event before calculating the fault tree."], promote: false };
    const names = (list: DiagramNode[]) => list.map(node => `"${node.title}"`).join(", ");
    const multipleParents = nodes.filter(node => edges.filter(edge => edge.from === node.id).length > 1);
    if (multipleParents.length) {
      return { top: null, errors: [`${names(multipleParents)} has more than one parent. A fault-tree node has exactly one parent.`], promote: false };
    }
    const roots = nodes.filter(node => !edges.some(edge => edge.from === node.id));
    if (roots.length === 0) return { top: null, errors: ["The tree has no top event: every item has a parent, which means the branches loop back on themselves."], promote: false };
    if (roots.length > 1) {
      return { top: null, errors: [`${roots.length} unconnected top-level items (${names(roots)}). A fault tree has exactly one top event — connect the others beneath a gate.`], promote: false };
    }
    const top = roots[0];
    if (isGate(top)) return { top, errors: [`The root of the tree is the ${gateLabel(top.type)} gate "${top.title}", not an event. A fault tree is rooted at a single top event.`], promote: false };
    const errors: string[] = [];
    const eventsWithDirectEventInputs = eventNodes.filter(node => edges.some(edge => edge.to === node.id && !isGate(nodes.find(item => item.id === edge.from))));
    if (eventsWithDirectEventInputs.length) errors.push(`${names(eventsWithDirectEventInputs)} must be developed through a logic gate rather than connected directly to another event.`);
    const emptyGates = nodes.filter(node => isGate(node) && !edges.some(edge => edge.to === node.id));
    if (emptyGates.length) errors.push(`${names(emptyGates)} has no inputs; connect at least one cause to the gate.`);
    const seen = new Set<number>();
    const queue = [top.id];
    while (queue.length) {
      const id = queue.shift() as number;
      if (seen.has(id)) continue;
      seen.add(id);
      edges.filter(edge => edge.to === id).forEach(edge => queue.push(edge.from));
    }
    const unreachable = nodes.filter(node => !seen.has(node.id));
    if (unreachable.length) errors.push(`${names(unreachable)} is not connected to the top event.`);
    return { top, errors, promote: top.type !== "event top" };
  }

  async function runAnalysis() {
    const check = checkTree();
    if (!check.top || check.errors.length) {
      setAnalysis(null); setResultVisible(false);
      notifyError(check.errors.join(" "));
      return;
    }
    const top = check.top;
    setCalculating(true);
    setNodes(current => current.map(node => {
      if (isGate(node)) return node;
      if (node.id === top.id) return { ...node, type: "event top" };
      const hasInputGate = edges.some(edge => edge.to === node.id && isGate(nodes.find(item => item.id === edge.from)));
      return { ...node, type: hasInputGate ? "event intermediate" : "event basic" };
    }));
    try {
      const response = await apiFetch("/api/fta/calculate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ nodes, edges: edges.map(edge => ({ from: edge.from, to: edge.to })), assets }), cache: "no-store" });
      const payload = await response.json().catch(() => null) as Analysis | { error?: string } | null;
      if (!response.ok || !payload || "error" in payload) throw new Error((payload as { error?: string } | null)?.error || "FTA calculation failed.");
      setSelected(top.id);
      setAnalysis(payload as Analysis);
    setResultVisible(true);
    setPaneOpen(true);
    setNotice("");
    } catch (error) {
      setAnalysis(null); setResultVisible(false);
      notifyError(error instanceof Error ? error.message : "FTA calculation failed.");
    } finally {
      setCalculating(false);
    }
  }

  const grid = canvasGridMetrics(zoom, pan);
  const gridStyle = { "--grid-small": `${grid.small}px`, "--grid-large": `${grid.large}px`, "--grid-x": `${grid.x}px`, "--grid-y": `${grid.y}px` } as CSSProperties;
  const topLevelItems = nodes.filter(node => !edges.some(edge => edge.from === node.id));
  return <section className="workbench fta-workbench fta-standard" style={{ "--component-library-width": `${libraryWidth}px` } as CSSProperties} onClick={() => setContextMenu(null)}>
    {analysis && <ModuleKpis
      className="fta-header-kpis"
      ariaLabel="Fault tree quantification results"
      metrics={[
        { symbol: "Q(t)", name: "Top event probability", value: analysis.probability.toExponential(4), primary: true },
        { symbol: "λ", name: "Equivalent failure rate", value: Number.isFinite(analysis.failureRate) ? formatRate(analysis.failureRate, rate.mode) : "—" },
        { symbol: "MTBF", name: "Mean time between failures", value: Number.isFinite(analysis.mtbf) ? Math.round(analysis.mtbf).toLocaleString() : "—", unit: "h" },
        { symbol: "A", name: "Steady-state availability", value: `${(analysis.availability * 100).toFixed(6)}%` },
        { symbol: "MCS", name: "Minimal cut sets", value: String(analysis.cutSets.length) },
      ]}
      action={<button type="button" className="header-kpis-action" onClick={() => setExplanationVisible(true)}>Explanation</button>}
    />}
    <header className="workbench-toolbar">
      <button className={`wb-action history-action ${panMode ? "active" : ""}`} aria-pressed={panMode} onClick={() => setPanMode(value => !value)} title={panMode ? "Pan mode is on — click to return to selection" : "Pan the canvas (or hold Space / drag with middle mouse)"}><Icons.pan/>Pan</button>
      <button className="wb-action history-action save-action" onClick={() => void saveNow()} disabled={saving} aria-busy={saving} data-action-state={saving ? "loading" : notice.startsWith("Saved") ? "success" : undefined} title={saveTarget ? `Save to ${saveTarget}` : "Save — choose a workspace location"}><Icons.save/>{saving ? "Saving…" : notice.startsWith("Saved") ? "Saved" : "Save"}</button>
      <button className="wb-action history-action" onClick={undo} title="Undo (Ctrl+Z)"><Icons.undo/>Undo</button>
      <button className="wb-action history-action" onClick={redo} title="Redo (Ctrl+Y)"><Icons.redo/>Redo</button>
      <span className="wb-separator"/>
      <button className="wb-action run" onClick={runAnalysis} disabled={calculating}>{calculating ? <Spinner/> : <Icons.play/>}{calculating ? "Calculating…" : "Calculate"}</button>
      <button className="wb-action clear" onClick={() => void clearTree()}>Clear</button>
      <span className="wb-separator"/>
      <RateFormatToggle kind="lambda" mode={rate.mode} onToggle={rate.toggle} />
    </header>
    <div className="workbench-body">
      <aside className="component-library">
        <div className="library-heading"><strong>Data Register</strong><button onClick={() => { void loadProjectRegister(documentPath).then(result => { setAssets(result.assets); setRegisterPath(result.registerPath); }); }} title="Refresh from Data Register">&#8635;</button></div>
        <label className="library-search"><Icons.search/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find component"/></label>
        <div className="library-scroll">{filteredAssets.map(asset => <button className="library-card" key={asset.id} draggable onDragStart={event => beginLibraryDrag(event, asset)} onDragEnd={endLibraryDrag} onClick={() => { if (!libraryDragInProgress.current) addAsset(asset); }}>
          <strong>{asset.description}</strong><span className="lambda">λ: {formatRate(asset.lambda, rate.mode)} /h</span><span className="mtbf">MTBF: {asset.lambda ? Math.round(meanTimeBetweenFailures(asset.lambda)).toLocaleString() : "—"} h</span><span className="mttr">MTTR: {asset.mttr} h</span><small>{asset.tag}</small>
        </button>)}</div>
        <button className="library-resizer" type="button" aria-label="Resize component library" title="Drag to resize component library" onPointerDown={resizeLibrary}/>
      </aside>
      <div ref={canvasWrapRef} className={`workbench-canvas-wrap ${dragOver ? "drop-ready" : ""} ${panMode ? "pan-active" : ""}`} style={gridStyle} onPointerDown={startPan} onDragEnter={event => { event.preventDefault(); setDragOver(true); }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setDragOver(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false); }} onDrop={drop}>
        {notice && <div className="workbench-notice" role="status"><span>{notice}</span>{topLevelItems.length > 1 && <button type="button" className="notice-action" onClick={connectTopLevelItems}>Connect top-level items</button>}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        <div className="workbench-canvas" style={{ transform: `translate(${pan.x}px,${pan.y}px)` }}>
          <div className="workbench-canvas-zoom" style={{ "--canvas-zoom": zoom / 100 } as CSSProperties}>
          <svg className="connections">{edges.map((edge, index) => {
            const arrow = edgeArrow(edge);
            return <g key={`${edge.from}-${edge.to}-${index}`}><path data-export-edge="true" data-export-from={edge.from} data-export-to={edge.to} className={`diagram-edge ${selectedEdge === index ? "selected" : ""}`} d={edgePath(edge)} onPointerDown={event => { if (panMode || spaceHeld.current) return; event.preventDefault(); event.stopPropagation(); setSelectedEdge(index); setSelected(0); }}/>{arrow && <polygon className="flow-arrow" points="-6,-4 6,0 -6,4" transform={`translate(${arrow.x} ${arrow.y}) rotate(${arrow.angle})`}/>}</g>;
          })}{portDrag && <path className="connection-preview" d={`M${portDrag.start.x} ${portDrag.start.y} L${portDrag.current.x} ${portDrag.current.y}`}/>}</svg>
          {edges.map((edge, index) => selectedEdge === index ? <button key={`handle-${index}`} className="edge-handle" style={{ left: edgeHandle(edge).x, top: edgeHandle(edge).y }} onPointerDown={event => dragEdgeHandle(event, index)} title="Drag to adjust connector bend"/> : null)}
          {nodes.map(node => {
            const asset = node.assetId ? assets.find(item => item.id === node.assetId) : undefined;
            const gate = isGate(node);
            const gateId = gate ? `G${nodes.filter(isGate).findIndex(item => item.id === node.id) + 1}` : "";
            const repeated = !gate && Boolean(node.assetId) && nodes.filter(item => !isGate(item) && item.assetId === node.assetId).length > 1;
            const nodeProbability = resultVisible && analysis?.topEvent === node.title ? analysis.probability : 0;
            return <div data-export-node="true" data-export-id={node.id} data-export-type={node.type} key={node.id} className={`workbench-node ${gate ? "logic-gate-node" : "fta-event-node"} ${node.type.replaceAll(" ", "-")} editing ${resultVisible ? "calculated-symbol" : ""} ${selected === node.id ? "selected" : ""}`} style={{ left: node.x, top: node.y }} onPointerDown={event => dragNode(event, node)} onClick={event => { event.stopPropagation(); setSelected(node.id); setSelectedEdge(null); if (!analysis) setPaneOpen(true); }} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); setSelected(node.id); setContextMenu({ nodeId: node.id, x: event.clientX, y: event.clientY }); }}>
              {(["top", "bottom"] as PortSide[]).map(side => <span key={side} className={`port ${side}`} data-port-node={node.id} data-port-side={side} onPointerDown={event => startPortDrag(event, node, side)} title={side === "top" ? "Output — drag to the bottom dot of the parent gate or event" : "Input — drag to the top dot of a cause"}/>)}
              {gate ? <GateGraphic type={node.type} id={gateId} probability={nodeProbability} calculated={resultVisible}/> : resultVisible ? <StandardEventGraphic type={node.type as EventType} title={asset?.tag ?? node.title} description={asset?.description ?? node.subtitle} repeated={repeated} probability={nodeProbability}/> : <><strong className="part-number">{asset?.tag ?? node.title}</strong><div className="block-values"><span><b>λ</b>{formatRate(asset?.lambda ?? node.failureRate ?? 0, rate.mode)} /h</span><span><b>MTBF</b>{asset?.lambda ? Math.round(meanTimeBetweenFailures(asset.lambda)).toLocaleString() : "—"} h</span><span><b>MTTR</b>{asset?.mttr ?? node.mttr ?? 0} h</span></div><small className="component-name">{asset?.description ?? node.subtitle}</small></>}
            </div>;
          })}
          </div>
        </div>
        <footer className="workbench-status zoom-only" aria-label="Canvas zoom"><div className="zoom-control"><button type="button" onClick={() => setZoom(Math.max(MIN_CANVAS_ZOOM, zoom - 10))} aria-label="Zoom out">−</button><input aria-label="Zoom level" type="range" min={MIN_CANVAS_ZOOM} max={MAX_CANVAS_ZOOM} step="10" value={zoom} onChange={event => setZoom(Number(event.target.value))}/><button type="button" onClick={() => setZoom(Math.min(MAX_CANVAS_ZOOM, zoom + 10))} aria-label="Zoom in">+</button><b>{zoom}%</b><span className="zoom-divider"/><button type="button" className="zoom-text-button" onClick={fitView} title="Fit all nodes in view">Fit</button><button type="button" className="zoom-text-button" onClick={resetView} title="Reset zoom to 100%">100%</button></div></footer>
      </div>
    </div>
    {explanationVisible && analysis && <div className="gate-dialog-backdrop" role="dialog" aria-modal="true" onPointerDown={event => { if (event.target === event.currentTarget) setExplanationVisible(false); }}><section className="gate-dialog explanation-dialog"><span>IEC 61025 PROVISIONAL ANALYSIS</span><h2>{analysis.topEvent}</h2><div className="explanation-blocks">{nodes.filter(node => !isGate(node)).map(node => <article key={node.id}><b>{node.title}</b><small>{node.subtitle}</small></article>)}</div><p>{analysis.cutSetsSupported ? <>For AND/OR logic, Boolean reduction identifies these minimal cut sets: <strong>{analysis.cutSets.length ? analysis.cutSets.map(set => `{${set.join(", ")}}`).join(", ") : "none resolved"}</strong>.</> : <>Minimal cut sets are not reported because this tree contains XOR or NOT logic. Cut-set reduction in this tool is limited to AND/OR gates.</>}</p><p>The final operation applies <code>{analysis.formula}</code>, producing Q(t) = {analysis.probability.toExponential(4)} and an exponential-equivalent rate at the selected mission time of λ = {Number.isFinite(analysis.failureRate) ? formatRate(analysis.failureRate, rate.mode) : "—"}/h. Event probabilities are assumed independent. Dynamic PAND, SEQ and SPARE logic requires a Markov or simulation method.</p><button className="group-create" onClick={() => setExplanationVisible(false)}>Close</button></section></div>}
    {pendingGate && <div className="gate-dialog-backdrop" role="dialog" aria-modal="true"><section className="gate-dialog"><span>FAULT-TREE LOGIC</span><h2>Select the causal relationship</h2><p>The selected standard gate is inserted between these two events. Connect further causes to the bottom dot of that gate; they become additional inputs of the same gate.</p><div><button onClick={() => confirmGate("gate and")}>AND</button><button onClick={() => confirmGate("gate or")}>OR</button><button onClick={() => confirmGate("gate xor")}>XOR</button><button onClick={() => confirmGate("gate not")}>NOT</button></div><button className="gate-cancel" onClick={() => setPendingGate(null)}>Cancel</button></section></div>}
    {contextMenu && (() => { const node = nodes.find(item => item.id === contextMenu.nodeId); return node ? <div className="gate-change-menu fta-context-menu" style={{ left: contextMenu.x, top: contextMenu.y }} onClick={event => event.stopPropagation()}>{isGate(node) ? <><strong>Change logic gate</strong>{(["gate and", "gate or", "gate xor", "gate not"] as GateType[]).map(type => <button key={type} onClick={() => changeGate(node.id, type)}><span className={`mini-gate ${type.replace("gate ", "")}`}/>{gateLabel(type)}</button>)}</> : <><strong>Set event type</strong>{(["event top", "event intermediate", "event basic"] as EventType[]).map(type => <button key={type} onClick={() => changeEvent(node.id, type)}>{type.replace("event ", "").replace(/^./, value => value.toUpperCase())} event</button>)}</>}<button className="context-delete" onClick={removeSelected}>Delete selected</button></div> : null; })()}
    <SaveDialog open={saveOpen} kind="fta" defaultFolder={saveFolder} defaultName={saveName} data={{ nodes, edges }} onClose={() => setSaveOpen(false)} onSaved={handleSaved}/>
  </section>;
}

