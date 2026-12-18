"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icons } from "@/lib/icons";
import {
  defaultFmecaItem,
  defaultFmecaMode,
  formatCriticality,
  normalizeFrequency,
  normalizeSeverity,
  FMECA_FREQUENCIES,
  FMECA_SEVERITIES,
  type FmecaItemRecord,
  type FmecaMode,
  type FmecaModeRecord,
  type FmecaFrequency,
  type FmecaSeverity,
  type FmecaAnalysis,
} from "@/engine/fmeca";
import {
  en50126FrequencyDef,
  en50126RiskLevel,
  en50126RiskLevelDef,
  en50126SeverityDef,
  EN50126_RISK_LEVELS,
  type En50126RiskLevel,
} from "@/engine/en50126";
import { isFmecaDocument, readFmeca, saveFmeca, REGISTER_UPDATED_EVENT, type FmecaDocument, type Asset } from "@/data/workspace";
import { loadDocument, queueDocumentSave, saveDocument } from "@/services/documents/client";
import { loadProjectRegister } from "@/services/documents/project-register";
import SaveDialog from "@/components/documents/SaveDialog";
import type { ExportRow } from "@/components/reporting/ExportDialog";
import { notifyError } from "@/lib/notify";
import { ExcelColumnFilter, excelFilterMatches, sortRowsBy, type ExcelSortState } from "@/components/ui/excel-column-filter";

const DEFAULT_MISSION_TIME = 1;
/* The EN 50126 matrix is narrow by nature; abbreviate the axis labels so the
   six frequency classes stay readable instead of stacking letter by letter. */
const FREQUENCY_ABBREVIATIONS: Record<string, string> = {
  Frequent: "FRQ",
  Probable: "PRB",
  Occasional: "OCC",
  Remote: "REM",
  Improbable: "IMP",
  "Highly improbable": "HIP",
};
/* Widths fit each worksheet title on one line at the 10.5px header size, so the
   header reads as a single Excel-style row without clipped or wrapped labels. */
const FMECA_COLUMN_WIDTHS = [128, 118, 134, 124, 106, 114, 114, 130, 188, 112, 126, 138, 140, 170, 132, 118, 38];
const FMECA_MODE_KEYS = ["failureMode", "cause", "missionPhase", "localEffect", "nextEffect", "endEffect", "detection", "compensating", "severity", "probability", "beta", "alpha", "lambdaP", "time", "cm"] as const;
const MIN_COLUMN_WIDTH = 44;
const MAX_COLUMN_WIDTH = 360;

type ResizableHeaderProps = {
  children?: ReactNode;
  className?: string;
  index: number;
  width: number;
  onResize: (index: number, width: number) => void;
  ariaLabel?: string;
};

function ResizableHeader({ children, className, index, width, onResize, ariaLabel }: ResizableHeaderProps) {
  function startResize(event: React.PointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = width;
    const move = (pointerEvent: PointerEvent) => {
      const nextWidth = Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, startWidth + pointerEvent.clientX - startX));
      onResize(index, nextWidth);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  }

  return <th className={className} aria-label={ariaLabel}>
    {children}
    <span
      className="fmeca-column-resizer"
      role="separator"
      aria-label={`Resize ${typeof children === "string"  ? children : ariaLabel ?? "column"}`}
      aria-orientation="vertical"
      aria-valuemin={MIN_COLUMN_WIDTH}
      aria-valuemax={MAX_COLUMN_WIDTH}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      onPointerDown={startResize}
      onDoubleClick={() => onResize(index, FMECA_COLUMN_WIDTHS[index] ?? 92)}
      onKeyDown={event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        onResize(index, Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, width + (event.key === "ArrowRight" ? 8 : -8))));
      }}
    />
  </th>;
}

function defaultDocument(): FmecaDocument {
  return { formulaVersion: "mil-std-1629a-v1", mode: "fmea", items: [], options: { missionTime: DEFAULT_MISSION_TIME } };
}

function newManualItem(): FmecaItemRecord {
  return {
    id: crypto.randomUUID(),
    reference: "NEW-ITEM",
    item: "New item",
    function: "",
    modes: [defaultFmecaMode(1)],
  };
}

function seedFromAsset(asset: Asset): FmecaItemRecord {
  const seeded = defaultFmecaItem({ id: asset.id, tag: asset.tag, description: asset.description, lambda: asset.lambda, mission: asset.mission });
  return { ...seeded, id: crypto.randomUUID() };
}

function severityLabel(value: FmecaSeverity) {
  return en50126SeverityDef(value).short;
}

function frequencyLabel(value: FmecaFrequency) {
  return en50126FrequencyDef(value).short;
}

function riskLabel(value: En50126RiskLevel) {
  return en50126RiskLevelDef(value).label;
}

type Props = {
  documentPath?: string;
  onReportChange?: (rows: ExportRow[]) => void;
  onModeChange?: (mode: FmecaMode) => void;
};

export default function FmecaWorkbench({ documentPath, onReportChange, onModeChange }: Props) {
  const [record, setRecord] = useState<FmecaDocument>(() => defaultDocument());
  const [register, setRegister] = useState<Asset[]>([]);
  const [registerSource, setRegisterSource] = useState("Loading Data Register…");
  const [registerLoading, setRegisterLoading] = useState(true);
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState("");
  const [tableQuery, setTableQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [tableSort, setTableSort] = useState<ExcelSortState>(null);
  const [columnWidths, setColumnWidths] = useState(FMECA_COLUMN_WIDTHS);
  const hydratedPath = useRef<string | null>(null);

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    const apply = (next: FmecaDocument) => {
      setRecord({
        ...next,
        options: { missionTime: Number(next.options?.missionTime) || DEFAULT_MISSION_TIME },
        items: next.items.map(item => ({
          ...item,
          modes: item.modes.map(mode => ({
            ...mode,
            severity: normalizeSeverity(String(mode.severity)),
            probability: normalizeFrequency(String(mode.probability)),
          })),
        })),
      });
    };

    void (async () => {
      if (!documentPath) {
        const saved = await readFmeca();
        if (!active) return;
        apply(saved ?? defaultDocument());
        hydratedPath.current = "";
        setHydrated(true);
        const response = await fetch("/api/save-locations?kind=fmeca", { cache: "no-store" }).catch(() => null);
        const payload = response?.ok ? await response.json() as { locations?: { fmeca?: string | null } } : null;
        const remembered = payload?.locations?.fmeca;
        if (!active || typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isFmecaDocument(remote)) return;
        apply(remote);
        hydratedPath.current = remembered;
        setSaveTarget(remembered);
      } else {
        hydratedPath.current = null;
        const remote = await loadDocument(documentPath);
        if (!active) return;
        if (isFmecaDocument(remote)) apply(remote);
        hydratedPath.current = documentPath;
        setHydrated(true);
      }
    })();

    return () => { active = false; };
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setRegisterLoading(true);
    const applyRegister = (assets: Asset[], source: string) => {
      setRegister(assets);
      setRegisterSource(source);
      setRegisterLoading(false);
    };
    const refresh = (event?: Event) => {
      const detail = (event as CustomEvent<Asset[]> | undefined)?.detail;
      if (Array.isArray(detail)) { applyRegister(detail, "Data Register"); return; }
      void loadProjectRegister(documentPath).then(result => { if (active) applyRegister(result.assets, result.source); }).catch(() => { if (active) applyRegister([], "Data Register unavailable"); });
    };
    void loadProjectRegister(documentPath).then(result => {
      if (!active) return;
      applyRegister(result.assets, result.source);
    }).catch(() => {
      if (active) applyRegister([], "Data Register unavailable");
    });
    window.addEventListener(REGISTER_UPDATED_EVENT, refresh);
    return () => { active = false; window.removeEventListener(REGISTER_UPDATED_EVENT, refresh); };
  }, [documentPath]);

  function mergeRegisterItems(current: FmecaDocument, assets: Asset[]): FmecaDocument {
    const linked = new Map(current.items.filter(item => item.assetId).map(item => [item.assetId as string, item]));
    const manual = current.items.filter(item => !item.assetId);
    const fromRegister = assets.map(asset => {
      const existing = linked.get(asset.id);
      return existing ? { ...existing, reference: asset.tag, item: asset.description } : seedFromAsset(asset);
    });
    return { ...current, items: [...fromRegister, ...manual] };
  }

  useEffect(() => {
    if (!hydrated || registerLoading || !register.length) return;
    setRecord(current => mergeRegisterItems(current, register));
  }, [hydrated, register, registerLoading]);

  const [analysis, setAnalysis] = useState<FmecaAnalysis | null>(null);

  useEffect(() => {
    let active = true;
    setAnalysis(null);
    void fetch("/api/calculate/fmeca", {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ items: record.items, options: { mode: record.mode, missionTime: record.options.missionTime } }),
    }).then(async response => {
      if (!response.ok) throw new Error("FMECA analysis failed");
      return response.json() as Promise<FmecaAnalysis>;
    }).then(result => { if (active) setAnalysis(result); }).catch(() => { if (active) setNotice("Unable to calculate FMECA analysis."); });
    return () => { active = false; };
  }, [record.items, record.mode, record.options.missionTime]);

  function snapshot(): FmecaDocument {
    return { ...record };
  }

  useEffect(() => {
    if (!hydrated) return;
    const next = snapshot();
    void saveFmeca(next, saveTarget ?? undefined);
    if (saveTarget && hydratedPath.current === saveTarget) queueDocumentSave(saveTarget, next);
  }, [record, hydrated, saveTarget]);

  useEffect(() => {
    if (!analysis) return;
    const rows: ExportRow[] = [];
    for (const result of analysis.items) {
      for (const mode of result.modes) {
        const row: ExportRow = {
          reference: result.item.reference,
          item: result.item.item,
          failureMode: mode.failureMode,
          cause: mode.cause || "—",
          localEffect: mode.localEffect || "—",
          nextEffect: mode.nextEffect || "—",
          endEffect: mode.endEffect || "—",
          severity: `${mode.severity} — ${severityLabel(mode.severity)}`,
          frequency: `${frequencyLabel(mode.probability)}`,
          risk: riskLabel(mode.riskLevel),
          detection: mode.detection || "—",
        };
        if (record.mode === "fmeca") {
          row.beta = mode.beta.toFixed(2);
          row.alpha = mode.alpha.toFixed(3);
          row.lambdaP = mode.lambdaP.toExponential(3);
          row.time = String(mode.time);
          row.cm = formatCriticality(mode.cm);
          row.cr = formatCriticality(result.cr[mode.severity]);
        }
        rows.push(row);
      }
    }
    onReportChange?.(rows);
  }, [analysis, record.mode, onReportChange]);

  useEffect(() => {
    onModeChange?.(record.mode);
  }, [record.mode, onModeChange]);

  function updateOptions(patch: Partial<FmecaDocument["options"]>) {
    setRecord(current => ({ ...current, options: { ...current.options, ...patch } }));
  }

  function updateItem(id: string, patch: Partial<FmecaItemRecord>) {
    setRecord(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...patch } : item) }));
  }

  function addItem() {
    setRecord(current => ({ ...current, items: [...current.items, newManualItem()] }));
  }

  function removeItem(id: string) {
    setRecord(current => ({ ...current, items: current.items.filter(item => item.id !== id) }));
  }

  function addMode(itemId: string) {
    setRecord(current => ({
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, modes: [...item.modes, defaultFmecaMode(item.modes.length + 1)] } : item),
    }));
  }

  function removeMode(itemId: string, modeId: string) {
    setRecord(current => ({
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, modes: item.modes.filter(mode => mode.id !== modeId) } : item),
    }));
  }

  function updateMode(itemId: string, modeId: string, patch: Partial<FmecaModeRecord>) {
    setRecord(current => ({
      ...current,
      items: current.items.map(item => item.id === itemId
        ? { ...item, modes: item.modes.map(mode => mode.id === modeId ? { ...mode, ...patch } : mode) }
        : item),
    }));
  }

  function importRegister() {
    if (registerLoading) { notifyError("The Data Register is still loading.", "Try again in a moment."); return; }
    if (!register.length) { notifyError("The Data Register is empty.", "Add components there first."); return; }
    setRecord(current => mergeRegisterItems(current, register));
    setNotice(`Imported ${register.length} item${register.length === 1 ? "" : "s"} from the Data Register.`);
  }

  function syncRegister() {
    if (registerLoading) { notifyError("The Data Register is still loading.", "Try again in a moment."); return; }
    if (!register.length) { notifyError("The Data Register is empty.", "Add components there first."); return; }
    setRecord(current => mergeRegisterItems(current, register));
    setNotice(`Synced with the Data Register — ${register.length} item${register.length === 1 ? "" : "s"}.`);
  }

  async function saveNow() {
    if (!saveTarget) { setSaveOpen(true); return; }
    setSaving(true);
    const saved = await saveDocument(saveTarget, snapshot(), true);
    setSaving(false);
    if (!saved) { notifyError("Save failed.", "Your latest changes remain open — check the connection and try again."); return; }
    setNotice(`Saved to ${saveTarget}.`);
  }

  function handleSaved(path: string) {
    hydratedPath.current = path;
    setSaveTarget(path);
    const params = new URLSearchParams(window.location.search);
    params.set("project", path.split("/")[0] || "");
    params.set("file", path);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    setNotice(`Saved to ${path}.`);
  }

  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  if (!analysis) return <section className="fmeca-workbench"><div className="workspace-empty">Calculating analysis…</div></section>;
  const saveName = saveTarget?.split("/").pop() || "Untitled FMECA";
  const quantitative = record.mode === "fmeca";
  /** Mode criticality from the worksheet cells, shown in both views. */
  function modeCm(mode: FmecaModeRecord) {
    const clamp = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
    const mission = record.options.missionTime;
    const fallbackTime = Number.isFinite(mission) && mission > 0 ? mission : 1;
    const time = Number.isFinite(mode.time) && mode.time > 0 ? mode.time : fallbackTime;
    const lambdaP = Number.isFinite(mode.lambdaP) && mode.lambdaP >= 0 ? mode.lambdaP : 0;
    return clamp(mode.beta) * clamp(mode.alpha) * lambdaP * 1e-6 * time;
  }
  function fmecaModeValue(mode: FmecaModeRecord, key: string): string | number {
    switch (key) {
      case "severity": return FMECA_SEVERITIES.find(item => item.value === mode.severity)?.label ?? String(mode.severity);
      case "probability": return FMECA_FREQUENCIES.find(item => item.value === mode.probability)?.label ?? String(mode.probability);
      case "cm": return formatCriticality(modeCm(mode));
      default: return String((mode as unknown as Record<string, unknown>)[key] ?? "");
    }
  }
  const hasModeFilters = FMECA_MODE_KEYS.some(key => columnFilters[key]);
  function modeMatches(mode: FmecaModeRecord) {
    return FMECA_MODE_KEYS.every(key => excelFilterMatches(columnFilters[key] ?? "", fmecaModeValue(mode, key)));
  }
  /** Filters the modes of one item and, when a mode column is being sorted,
   *  orders the surviving modes by that column. */
  function visibleModes(result: (typeof visibleResults)[number]) {
    const matched = result.modes.filter(modeMatches);
    const sortsModes = FMECA_MODE_KEYS.includes((tableSort?.key ?? "") as (typeof FMECA_MODE_KEYS)[number]);
    return sortsModes ? sortRowsBy(matched, tableSort, fmecaModeValue) : matched;
  }
  const visibleResults = analysis.items.filter(result =>
    `${result.item.reference} ${result.item.item} ${result.item.function}`.toLowerCase().includes(tableQuery.toLowerCase()) &&
    excelFilterMatches(columnFilters.item ?? "", result.item.reference) &&
    (!hasModeFilters || result.modes.some(modeMatches)),
  );
  const sortedResults = sortRowsBy(visibleResults, tableSort, (result, key) => {
    if (key === "item") return result.item.reference;
    const mode = visibleModes(result)[0] ?? result.modes[0];
    return mode ? fmecaModeValue(mode, key) : "";
  });
  const columnHeaders = ["Description / P/N", "Failure scenario", "Contributing cause", "Operating phase", "Local impact", "System impact", "Service impact", "Detection method", "Preventive / recovery controls", "Initial severity", "Initial occurrence", "Effect likelihood (β)", "Mode rate share (α)", "Base failure rate λ (FPMH)", "Operating time (h)", "Mode criticality", ""];
  function fmecaHeaderFilter(index: number, header: string) {
    if (!header) return null;
    if (index === 0) {
      return (
        <ExcelColumnFilter
          label={header}
          values={record.items.map(item => item.reference)}
          value={columnFilters.item ?? ""}
          onChange={value => setColumnFilters(current => ({ ...current, item: value }))}
          onSort={direction => setTableSort({ key: "item", direction })}
        />
      );
    }
    const key = FMECA_MODE_KEYS[index - 1];
    if (!key) return header;
    return (
      <ExcelColumnFilter
        label={header}
        values={record.items.flatMap(item => item.modes.map(mode => fmecaModeValue(mode, key)))}
        value={columnFilters[key] ?? ""}
        numeric={["beta", "alpha", "lambdaP", "time", "cm"].includes(key)}
        onChange={value => setColumnFilters(current => ({ ...current, [key]: value }))}
        onSort={direction => setTableSort({ key, direction })}
      />
    );
  }
  const visibleColumnWidths = columnWidths;
  const resizeColumn = (visibleIndex: number, width: number) => {
    setColumnWidths(current => current.map((value, index) => index === visibleIndex ? width : value));
  };
  const modeCount = record.items.reduce((sum, item) => sum + item.modes.length, 0);
  const criticalModes = analysis.criticalItems.length;
  const worstRisk = analysis.worstRisk;

  return (
    <section className="fmeca-workbench">
      <header className="fmeca-toolbar">
        <div className="fmeca-mode-group" role="group" aria-label="Analysis type">
          {(["fmea", "fmeca"] as const).map(mode => (
            <button key={mode} type="button" className={record.mode === mode ? "active" : ""} onClick={() => setRecord(current => ({ ...current, mode: mode as FmecaMode }))} title={mode === "fmea" ? "Failure Mode and Effects Analysis (Task 101)" : "FMECA with Criticality Analysis (Tasks 101 + 102)"}>
              {mode === "fmea" ? "FMEA" : "FMECA"}
            </button>
          ))}
        </div>

        <label className="fmeca-inline-field">Mission time (h)
          <input type="number" min="0.001" step="0.1" value={record.options.missionTime} onChange={event => updateOptions({ missionTime: Math.max(0.001, Number(event.target.value) || DEFAULT_MISSION_TIME) })}/>
        </label>

        <span className="fmeca-toolbar-spacer"/>

        <button type="button" className="fmeca-button" onClick={syncRegister} disabled={registerLoading} title={registerSource}><Icons.link/><span>Sync register</span></button>
        <button type="button" className="fmeca-button" onClick={() => void saveNow()} disabled={saving}><Icons.save/><span>{saving ? "Saving…" : "Save"}</span></button>
        <button type="button" className="fmeca-button primary" onClick={() => setSaveOpen(true)}><Icons.download/><span>Save as</span></button>
      </header>

      {notice && <div className="fmeca-statusbar notice-only"><button type="button" className="fmeca-notice" onClick={() => setNotice("")}>{notice}</button></div>}

      <div className="fmeca-layout">
        <div className="fmeca-main">
          <section className="fmeca-summary">
            <article className="fmeca-result-card primary">
              <span>Items</span>
              <strong>{record.items.length}</strong>
              <small>from the Data Register</small>
            </article>
            <article className="fmeca-result-card">
              <span>Failure modes</span>
              <strong>{modeCount}</strong>
              <small>recorded lines</small>
            </article>
            <article className={`fmeca-result-card ${criticalModes ? "critical" : ""}`}>
              <span>Intolerable / Undesirable</span>
              <strong>{criticalModes}</strong>
              <small>EN 50126 risk</small>
            </article>
            <article className={`fmeca-result-card risk-${worstRisk ?? "negligible"}`}>
              <span>Worst risk</span>
              <strong>{worstRisk ? riskLabel(worstRisk) : "—"}</strong>
              <small>EN 50126-1 Annex C</small>
            </article>
            {quantitative ? (
              <article className="fmeca-result-card primary">
                <span>Σ Cr</span>
                <strong>{formatCriticality(analysis.totalCr)}</strong>
                <small>criticality index</small>
              </article>
            ) : (
              <article className="fmeca-result-card">
                <span>Analysis</span>
                <strong>FMEA</strong>
                <small>qualitative</small>
              </article>
            )}
          </section>

          <div className="fmeca-toolrow">
            <label className="module-table-filter"><span>Filter items</span><input value={tableQuery} onChange={event => setTableQuery(event.target.value)} placeholder="Reference or item"/></label>
            <button type="button" className="fmeca-button" onClick={importRegister} disabled={registerLoading}><Icons.table/><span>Import register</span></button>
            <button type="button" className="fmeca-button" onClick={addItem}><Icons.plus/><span>Add item</span></button>
            <span className="fmeca-toolrow-note">{quantitative ? "FMECA uses β, α, λp and t to compute Cm and Cr; risk tiers follow EN 50126." : "FMEA uses the same full FMECA worksheet row, including β, α, λp, t, Cm and Cr; risk tiers follow EN 50126."}</span>
          </div>

          <div className="fmeca-sheet-scroll">
            <table className="fmeca-sheet">
              <colgroup>
                {visibleColumnWidths.map((width, index) => <col key={`fmeca-col-${index}`} style={{ width }}/>) }
              </colgroup>
              <thead>
                <tr>
                  {columnHeaders.map((header, index) => <ResizableHeader
                    key={`fmeca-heading-${index}`}
                    index={index}
                    width={visibleColumnWidths[index]}
                    onResize={resizeColumn}
                    className={index === 0 ? "sticky-col" : undefined}
                    ariaLabel={header || "Remove"}
                  >{fmecaHeaderFilter(index, header)}</ResizableHeader>)}
                </tr>
              </thead>
              <tbody>
                {sortedResults.map((result, index) => (
                  <Fragment key={`fmeca-item-${index}-${result.item.id}`}>
                    <tr className="fmeca-item-row fmeca-item-context" key={`fmeca-item-row-${index}`}>
                      <td className="sticky-col">
                        <input className="fmeca-ref" value={result.item.reference} onChange={event => updateItem(result.item.id, { reference: event.target.value })} aria-label="Item reference"/>
                        <input className="fmeca-item-name" value={result.item.item} onChange={event => updateItem(result.item.id, { item: event.target.value })} aria-label="Item name"/>
                      </td>
                      <td colSpan={16} className="fmeca-item-meta">
                        <span>Function <input value={result.item.function} onChange={event => updateItem(result.item.id, { function: event.target.value })} placeholder="Describe the item function"/></span>
                        <span className={`fmeca-worst sev-${result.worstSeverity}`}>Worst: {result.worstSeverity} — {severityLabel(result.worstSeverity)}</span>
                        <span className={`fmeca-worst risk-${result.worstRisk}`}>Risk: {riskLabel(result.worstRisk)}</span>
                        <span className="fmeca-cr">Σα = {result.alphaSum.toFixed(3)} Σ Cr = {formatCriticality(result.totalCr)}</span>
                        <span className="fmeca-item-actions">
                          <button type="button" onClick={() => addMode(result.item.id)} title="Add failure mode"><Icons.plus/></button>
                          <button type="button" onClick={() => removeItem(result.item.id)} title="Remove item"><Icons.trash/></button>
                        </span>
                      </td>
                    </tr>
                    {visibleModes(result).map(mode => (
                      <tr key={`fmeca-mode-${index}-${mode.id}`} className={`fmeca-mode-row sev-${mode.severity}`}>
                        <td className="sticky-col fmeca-mode-cell" title={`${result.item.item}${result.item.function ? ` — ${result.item.function}` : ""}`}><span className="fmeca-mode-tag">{result.item.reference} · {mode.id}</span></td>
                        <td><input value={mode.failureMode} onChange={event => updateMode(result.item.id, mode.id, { failureMode: event.target.value })} aria-label="Failure mode"/></td>
                        <td><input value={mode.cause} onChange={event => updateMode(result.item.id, mode.id, { cause: event.target.value })} aria-label="Cause"/></td>
                        <td><input value={mode.missionPhase} onChange={event => updateMode(result.item.id, mode.id, { missionPhase: event.target.value })} aria-label="Mission phase"/></td>
                        <td><input value={mode.localEffect} onChange={event => updateMode(result.item.id, mode.id, { localEffect: event.target.value })} aria-label="Local effect"/></td>
                        <td><input value={mode.nextEffect} onChange={event => updateMode(result.item.id, mode.id, { nextEffect: event.target.value })} aria-label="Next-higher effect"/></td>
                        <td><input value={mode.endEffect} onChange={event => updateMode(result.item.id, mode.id, { endEffect: event.target.value })} aria-label="End effect"/></td>
                        <td><input value={mode.detection} onChange={event => updateMode(result.item.id, mode.id, { detection: event.target.value })} aria-label="Detection method"/></td>
                        <td><input value={mode.compensating} onChange={event => updateMode(result.item.id, mode.id, { compensating: event.target.value })} aria-label="Compensating provision"/></td>
                        <td>
                          <select className={`sev-select sev-${mode.severity}`} value={mode.severity} onChange={event => updateMode(result.item.id, mode.id, { severity: event.target.value as FmecaSeverity })} aria-label="EN 50126 severity">
                            {FMECA_SEVERITIES.map(severity => <option key={severity.value} value={severity.value}>{severity.label}</option>)}
                          </select>
                        </td>
                        <td>
                          <select value={mode.probability} onChange={event => updateMode(result.item.id, mode.id, { probability: event.target.value as FmecaFrequency })} aria-label="EN 50126 frequency">
                            {FMECA_FREQUENCIES.map(frequency => <option key={frequency.value} value={frequency.value}>{frequency.label}</option>)}
                          </select>
                        </td>
                        <td><input type="number" min="0" max="1" step="0.01" value={mode.beta} onChange={event => updateMode(result.item.id, mode.id, { beta: Math.max(0, Math.min(1, Number(event.target.value))) })} aria-label="Beta"/></td>
                        <td><input type="number" min="0" max="1" step="0.001" value={mode.alpha} onChange={event => updateMode(result.item.id, mode.id, { alpha: Math.max(0, Math.min(1, Number(event.target.value))) })} aria-label="Alpha"/></td>
                        <td><input type="number" min="0" step="any" value={mode.lambdaP} onChange={event => updateMode(result.item.id, mode.id, { lambdaP: Math.max(0, Number(event.target.value)) })} aria-label="Part failure rate"/></td>
                        <td><input type="number" min="0" step="any" value={mode.time} onChange={event => updateMode(result.item.id, mode.id, { time: Math.max(0, Number(event.target.value)) })} aria-label="Operating time"/></td>
                        <td className="fmeca-computed">{formatCriticality(modeCm(mode))}</td>
                        <td><button type="button" className="fmeca-row-delete" onClick={() => removeMode(result.item.id, mode.id)} aria-label={`Remove ${mode.failureMode}`}><Icons.trash/></button></td>
                      </tr>
                    ))}
                    {!visibleModes(result).length && (
                      <tr key={`fmeca-empty-${index}`} className="fmeca-empty-row"><td colSpan={17}>{result.modes.length ? "No failure modes match these filters." : "No failure modes. Add one to continue the analysis."}</td></tr>
                    )}
                  </Fragment>
                ))}
                {!sortedResults.length && (
                  <tr><td colSpan={17} className="fmeca-table-empty">{record.items.length ? "No items match these filters." : "No items yet. Import the Data Register or add an item."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="fmeca-side">
          <section className="fmeca-card">
            <h3>EN 50126 risk matrix</h3>
            <p className="fmeca-card-note">Safety severity S1–S5 against frequency class. Counts show recorded modes; the cell colour is the EN 50126-1 Annex C risk tier.</p>
            <div className="fmeca-matrix-wrap">
              <table className="fmeca-matrix">
                <thead>
                  <tr><th>Sev</th>{FMECA_FREQUENCIES.map(frequency => <th key={frequency.value} title={`${frequency.label} - ${frequency.range}`} aria-label={frequency.label}>{FREQUENCY_ABBREVIATIONS[frequency.short] ?? frequency.short}</th>)}</tr>
                </thead>
                <tbody>
                  {FMECA_SEVERITIES.map(severity => (
                    <tr key={severity.value} className={`sev-${severity.value}`}>
                      <th title={severity.description}>{severity.value}</th>
                      {FMECA_FREQUENCIES.map(frequency => {
                        const level = en50126RiskLevel(severity.value, frequency.value);
                        const count = analysis.matrix[severity.value][frequency.value];
                        return <td key={frequency.value} className={`risk-${level} ${count > 0 ? "filled" : ""}`} title={`${severity.label} — ${frequency.label} — ${riskLabel(level)}`}>{count || ""}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="fmeca-risk-legend">
              {EN50126_RISK_LEVELS.map(level => <li key={level.value} className={`risk-${level.value}`} title={level.description}><i/>{level.label}</li>)}
            </ul>
          </section>

          <section className="fmeca-card">
            <h3>Risk distribution</h3>
            <table className="fmeca-mini-table">
              <thead><tr><th>EN 50126 tier</th><th>Modes</th></tr></thead>
              <tbody>
                {EN50126_RISK_LEVELS.map(level => (
                  <tr key={level.value} className={`risk-${level.value}`}><td>{level.label}</td><td>{analysis.riskCounts[level.value]}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="fmeca-card-note">Intolerable and Undesirable modes need reduction or a recorded, justified acceptance.</p>
          </section>

          <section className="fmeca-card">
            <h3>Cr by severity</h3>
            <table className="fmeca-mini-table">
              <thead><tr><th>Severity</th><th>Cr</th></tr></thead>
              <tbody>
                {FMECA_SEVERITIES.map(severity => {
                  const total = analysis.items.reduce((sum, item) => sum + item.cr[severity.value], 0);
                  return <tr key={severity.value} className={`sev-${severity.value}`}><td>{severity.value} — {severity.short}</td><td>{formatCriticality(total)}</td></tr>;
                })}
              </tbody>
            </table>
          </section>

          <section className="fmeca-card">
            <h3>Priority risk items</h3>
            {analysis.criticalItems.length ? (
              <ul className="fmeca-critical-list">
                {analysis.criticalItems.map((entry, index) => (
                  <li key={`${entry.item}-${entry.mode}-${index}`} className={`risk-${entry.riskLevel}`}>
                    <b>{entry.item}</b>
                    <span>{entry.mode}</span>
                    <em>{riskLabel(entry.riskLevel)} — {entry.severity} / {frequencyLabel(entry.frequency)} — Cm {formatCriticality(entry.cr)}</em>
                  </li>
                ))}
              </ul>
            ) : <p className="fmeca-card-note">No Intolerable or Undesirable failure modes recorded.</p>}
          </section>

          <details className="fmeca-method-note">
            <summary>Method and formulas used</summary>
            <p><b>EN 50126-1:2017 Annex C risk assessment.</b> Each failure mode is assigned a safety severity S1–S5 and a frequency class (Frequent to Highly improbable). The pair is read on the four-tier matrix to obtain Intolerable, Undesirable, Tolerable or Negligible risk. The railway RAMS basis is EN 50126, not the MIL-STD-1629A severity/probability classes.</p>
            <p><b>MIL-STD-1629A Task 101 (FMEA).</b> Each failure mode is assessed for its local, next-higher and end effect, detection method and compensating provision.</p>
            <p><b>Task 102 (Criticality Analysis).</b> The quantitative worksheet columns compute the mode criticality number Cm = β × α × λp × 10⁻⁶ × t and the item criticality Cr = Σ Cm within each EN 50126 severity class, with λp in failures per 10⁶ hours. They are shown in both the FMEA and FMECA views.</p>
            <p>β is the conditional probability that the failure effect occurs given the failure mode, α is the failure-mode ratio (Σα = 1 per item), λp is the part failure rate and t is the operating time in the mission phase. Criticality numbers are relative ranking indicators, not absolute probabilities (MIL-STD-1629A §4.4.3).</p>
          </details>

          {analysis.warnings.length > 0 && (
            <div className="fmeca-warnings" role="status">
              <strong>Worksheet checks</strong>
              <ul>{analysis.warnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul>
            </div>
          )}
        </aside>
      </div>

      <SaveDialog
        open={saveOpen}
        kind="fmeca"
        defaultFolder={saveFolder}
        defaultName={saveName}
        data={snapshot()}
        onClose={() => setSaveOpen(false)}
        onSaved={handleSaved}
      />
    </section>
  );
}
