"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icons } from "@/lib/icons";
import {
  type WeibullAnalysis,
  type WeibullBootstrap,
  type WeibullDataPoint,
  type WeibullLru,
  type WeibullMaterial,
  type WeibullMaterialLife,
  type WeibullMaterialLifeRow,
  type WeibullMethod,
  type WeibullOptions,
  type WeibullRegression,
} from "@/lib/analysis-types";
import { isWeibullDocument, readWeibull, saveWeibull, type WeibullDocument } from "@/data/workspace";
import { loadDocument, queueDocumentSave, saveDocument } from "@/services/documents/client";
import { readSaveLocations } from "@/services/documents/save-locations";
import { postCalculation } from "@/services/calculations/client";
import { evaluateMaterialRows, loadWeibullBootstrap } from "@/services/calculations/bootstrap";
import { ModuleKpis } from "@/components/layout/header-kpis";
import SaveDialog from "@/components/documents/SaveDialog";
import type { ExportRow } from "@/components/reporting/ExportDialog";
import WeibullPlot from "./WeibullPlot";
import { notifyError } from "@/lib/notify";
import { ExcelColumnFilter, excelFilterMatches, sortRowsBy, type ExcelSortDirection, type ExcelSortState } from "@/components/ui/excel-column-filter";
import { formatRate } from "@/lib/rate-format";

const DEFAULT_MISSION_TIMES = [100, 500, 1000, 5000, 10000];
const MATERIAL_COLUMN_DEFAULTS = [44, 180, 168, 66, 50, 96, 100, 88, 104, 126, 34];
const LIFE_DATA_COLUMN_DEFAULTS = [30, 104, 68, 112, 32];
const WEIBULL_COLUMN_MIN = 34;
const WEIBULL_COLUMN_MAX = 360;
const MATERIAL_FILTER_KEYS = ["component", "material", "eta", "beta", "fpmh", "reliability", "mtbf", "replaceAt", "replacementReliability"] as const;
const MATERIAL_NUMERIC_KEYS = new Set(["eta", "beta", "fpmh", "reliability", "mtbf", "replaceAt", "replacementReliability"]);
const FALLBACK_WEIBULL_OPTIONS: WeibullOptions = {
  method: "mrr",
  regression: "x-on-y",
  threeParameter: false,
  assumedBeta: 2,
  confidence: 0.9,
};

const EMPTY_MATERIAL_LIFE: WeibullMaterialLife = {
  lambda: Number.NaN,
  fpmh: Number.NaN,
  reliability: Number.NaN,
  mtbfYears: Number.NaN,
  reliabilityAtReplace: Number.NaN,
};

type MaterialRow = {
  lru: WeibullLru;
  library: WeibullMaterial | undefined;
  life: WeibullMaterialLife;
};

const EMPTY_ANALYSIS: WeibullAnalysis = {
  ok: false,
  error: "Calculating…",
  method: "mrr",
  regression: "x-on-y",
  beta: Number.NaN,
  eta: Number.NaN,
  t0: 0,
  r2: Number.NaN,
  n: 0,
  r: 0,
  suspended: 0,
  mttf: Number.NaN,
  bLives: [],
  plotPoints: [],
  rankPoints: [],
  line: { slope: Number.NaN, intercept: Number.NaN },
  betaCi: null,
  etaCi: null,
  betaCiIncludesOne: false,
  reliability: [],
  warnings: [],
  regime: "random",
  regimeLabel: "Calculating",
  regimeDescription: "The protected analysis service is calculating this result.",
  effectiveFailures: 0,
};

function ResizableWeibullHeader({ children, index, width, defaultWidth, onResize, className, ariaLabel, filter }: {
  children?: ReactNode;
  index: number;
  width: number;
  defaultWidth: number;
  onResize: (index: number, width: number) => void;
  className?: string;
  ariaLabel?: string;
  filter?: { value: string; options: string[]; onChange: (value: string) => void; onSort?: (direction: ExcelSortDirection) => void; numeric?: boolean };
}) {
  function startResize(event: React.PointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = width;
    const move = (pointerEvent: PointerEvent) => onResize(index, Math.max(WEIBULL_COLUMN_MIN, Math.min(WEIBULL_COLUMN_MAX, startWidth + pointerEvent.clientX - startX)));
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop, { once: true });
  }

  return <th className={className} aria-label={ariaLabel}>
    <span className="weibull-heading-label">{filter ? <ExcelColumnFilter label={ariaLabel ?? "Column"} values={filter.options} value={filter.value} onChange={filter.onChange} onSort={filter.onSort} numeric={filter.numeric}/> : children}</span>
    <span className="weibull-column-resizer" role="separator" aria-orientation="vertical" aria-label={`Resize ${typeof children === "string" ? children : ariaLabel ?? "column"}`} aria-valuemin={WEIBULL_COLUMN_MIN} aria-valuemax={WEIBULL_COLUMN_MAX} aria-valuenow={Math.round(width)} tabIndex={0} onPointerDown={startResize} onDoubleClick={() => onResize(index, defaultWidth)} onKeyDown={event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      onResize(index, Math.max(WEIBULL_COLUMN_MIN, Math.min(WEIBULL_COLUMN_MAX, width + (event.key === "ArrowRight" ? 8 : -8))));
    }}/>
  </th>;
}

const METHOD_LABELS: Record<WeibullMethod, string> = {
  mrr: "Median-rank regression",
  mle: "Maximum likelihood",
  weibayes: "WeiBayes (known β)",
};

function defaultDocument(bootstrap: WeibullBootstrap | null): WeibullDocument {
  return {
    formulaVersion: "weibull-iec61649-v1",
    points: bootstrap?.examples.annexE ?? [],
    options: { ...(bootstrap?.defaults ?? FALLBACK_WEIBULL_OPTIONS) },
    missionTimes: DEFAULT_MISSION_TIMES,
    material: { lrus: bootstrap?.materialExample ?? [], horizonYears: 10 },
  };
}

function parseMissionTimes(input: string) {
  return input
    .split(/[,;\s]+/)
    .map(value => Number(value.trim()))
    .filter(value => Number.isFinite(value) && value >= 0);
}

function formatValue(value: number, digits = 4) {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude >= 1e6 || magnitude < 1e-3) return value.toExponential(3);
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

function formatInterval(interval: [number, number] | null, confidence: number, oneSided = false) {
  if (!interval) return "approximate interval unavailable";
  const low = formatValue(interval[0]);
  const high = formatValue(interval[1]);
  if (oneSided) return `one-sided lower bound ${low}`;
  return `approx. ${(confidence * 100).toFixed(1)}% CI ${low} — ${high}`;
}

function suspendedTimesOf(points: WeibullDataPoint[]) {
  return points
    .filter(point => point.suspended && Number.isFinite(point.time) && point.time >= 0)
    .flatMap(point => {
      const quantity = Math.max(1, Math.min(2000, Math.round(point.quantity || 1)));
      return Array.from({ length: quantity }, () => point.time);
    });
}

type Props = {
  documentPath?: string;
  onReportChange?: (rows: ExportRow[]) => void;
};

export default function WeibullWorkbench({ documentPath, onReportChange }: Props) {
  const [bootstrap, setBootstrap] = useState<WeibullBootstrap | null>(null);
  const [record, setRecord] = useState<WeibullDocument>(() => defaultDocument(null));
  const [view, setView] = useState<"material" | "life">("material");
  const [missionInput, setMissionInput] = useState(DEFAULT_MISSION_TIMES.join(", "));
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState("");
  const [lifeFilter, setLifeFilter] = useState({ query: "", status: "all" });
  const [materialQuery, setMaterialQuery] = useState("");
  const [materialColumnFilters, setMaterialColumnFilters] = useState<Record<string, string>>({});
  const [materialSort, setMaterialSort] = useState<ExcelSortState>(null);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [lifeTimeFilter, setLifeTimeFilter] = useState("");
  const [lifeQtyFilter, setLifeQtyFilter] = useState("");
  const [lifeStatusFilter, setLifeStatusFilter] = useState("");
  const [lifeSort, setLifeSort] = useState<ExcelSortState>(null);
  const [libraryColumnFilters, setLibraryColumnFilters] = useState<Record<string, string>>({});
  const [librarySort, setLibrarySort] = useState<ExcelSortState>(null);
  const materialLibrary = bootstrap?.materialLibrary ?? [];
  const materialByKey = (key: string) => materialLibrary.find(entry => entry.key === key);
  function libraryColumnValue(entry: WeibullMaterial, key: string): string | number {
    switch (key) {
      case "material": return entry.material;
      case "beta": return entry.beta;
      case "failureMode": return entry.failureMode;
      case "lifeRange": return entry.lifeRange;
      case "eta": return entry.eta;
      case "reason": return entry.reason;
      default: return "";
    }
  }
  const visibleLibrary = sortRowsBy(
    materialLibrary.filter((entry) =>
      `${entry.material} ${entry.failureMode} ${entry.reason}`.toLowerCase().includes(libraryQuery.trim().toLowerCase()) &&
      Object.entries(libraryColumnFilters).every(([key, filter]) => excelFilterMatches(filter, libraryColumnValue(entry, key))),
    ),
    librarySort,
    libraryColumnValue,
  );
  const [materialColumnWidths, setMaterialColumnWidths] = useState(MATERIAL_COLUMN_DEFAULTS);
  const [lifeDataColumnWidths, setLifeDataColumnWidths] = useState(LIFE_DATA_COLUMN_DEFAULTS);
  const hydratedPath = useRef<string | null>(null);
  const filteredLifePoints = useMemo(() => {
    const matching = record.points.filter(point => {
      const matchesStatus = lifeFilter.status === "all" || (lifeFilter.status === "suspended" ? point.suspended : !point.suspended);
      const query = lifeFilter.query.trim().toLowerCase();
      return matchesStatus &&
        excelFilterMatches(lifeTimeFilter, point.time) &&
        excelFilterMatches(lifeQtyFilter, point.quantity) &&
        excelFilterMatches(lifeStatusFilter, point.suspended ? "Suspended" : "Failure") &&
        (!query || String(point.time).toLowerCase().includes(query) || String(point.quantity).toLowerCase().includes(query));
    });
    return sortRowsBy(matching, lifeSort, (point, key) => {
      if (key === "time") return point.time;
      if (key === "quantity") return point.quantity;
      if (key === "status") return point.suspended ? "Suspended" : "Failure";
      return "";
    });
  }, [record.points, lifeFilter, lifeTimeFilter, lifeQtyFilter, lifeStatusFilter, lifeSort]);

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    void (async () => {
      let metadata: WeibullBootstrap | null = null;
      try {
        metadata = await loadWeibullBootstrap();
        if (!active) return;
        setBootstrap(metadata);
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : "Could not load Weibull metadata.");
      }

      const apply = (next: WeibullDocument) => {
        setRecord({
          ...next,
          options: { ...(metadata?.defaults ?? FALLBACK_WEIBULL_OPTIONS), ...next.options },
          material: next.material ?? { lrus: metadata?.materialExample ?? [], horizonYears: 10 },
        });
        setMissionInput(next.missionTimes.join(", "));
      };

      if (!documentPath) {
        const saved = await readWeibull();
        if (!active) return;
        apply(saved ?? defaultDocument(metadata));
        hydratedPath.current = "";
        setHydrated(true);
        // Resume the file this account saved into last, the way RBD and FTA do.
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations.weibull;
        if (typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isWeibullDocument(remote)) return;
        apply(remote);
        hydratedPath.current = remembered;
        setSaveTarget(remembered);
      } else {
        hydratedPath.current = null;
        const remote = await loadDocument(documentPath);
        if (!active) return;
        if (isWeibullDocument(remote)) apply(remote);
        hydratedPath.current = documentPath;
        setHydrated(true);
      }
    })();

    return () => { active = false; };
  }, [documentPath]);

  const missionTimes = useMemo(() => parseMissionTimes(missionInput), [missionInput]);
  const [analysis, setAnalysis] = useState<WeibullAnalysis>(EMPTY_ANALYSIS);
  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void postCalculation<WeibullAnalysis>("/api/calculate/weibull", { points: record.points, options: record.options, missionTimes }, controller.signal)
        .then(payload => { if (!controller.signal.aborted) setAnalysis(payload); })
        .catch(error => {
          if (!controller.signal.aborted) setAnalysis(current => ({ ...current, ok: false, error: error instanceof Error ? error.message : "Weibull analysis failed." }));
        });
    }, 60);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [record.points, record.options, missionTimes, hydrated]);
  const suspendedTimes = useMemo(() => suspendedTimesOf(record.points), [record.points]);

  function snapshot(): WeibullDocument {
    return { ...record, missionTimes };
  }

  useEffect(() => {
    if (!hydrated) return;
    const next = snapshot();
    void saveWeibull(next, saveTarget ?? undefined);
    if (saveTarget && hydratedPath.current === saveTarget) queueDocumentSave(saveTarget, next);
  }, [record, missionTimes, hydrated, saveTarget]);

  useEffect(() => {
    if (!analysis.ok) { onReportChange?.([]); return; }
    const b10 = analysis.bLives.find(entry => entry.label === "B10")?.value ?? Number.NaN;
    const rows: ExportRow[] = [
      { parameter: "Shape parameter β", value: analysis.beta.toFixed(4), detail: formatInterval(analysis.betaCi, record.options.confidence) },
      { parameter: "Scale parameter η", value: formatValue(analysis.eta), detail: formatInterval(analysis.etaCi, record.options.confidence, analysis.method === "weibayes") },
      ...(analysis.t0 > 0 ? [{ parameter: "Location parameter t₀", value: formatValue(analysis.t0), detail: "Three-parameter Weibull failure-free life" }] : []),
      { parameter: "Mean time to failure", value: formatValue(analysis.mttf), detail: "Eq. 19: MTTF = t₀ + η × Γ(1 + 1/β)" },
      { parameter: "B10 life", value: formatValue(b10), detail: "Eq. 20: t(F) = t₀ + η × [−ln(1 − F)]^(1/β)" },
      { parameter: "Plot fit r²", value: analysis.r2.toFixed(4), detail: `${METHOD_LABELS[analysis.method]} — n = ${analysis.n}, r = ${analysis.r}, suspended = ${analysis.suspended}` },
      ...analysis.bLives.map(entry => ({ parameter: `${entry.label} life`, value: formatValue(entry.value), detail: `F = ${(entry.p * 100).toFixed(1)}%` })),
      ...analysis.reliability.map(point => ({
        parameter: `R(t) at t = ${formatValue(point.time)}`,
        value: `${(point.reliability * 100).toFixed(4)}%`,
        detail: `h(t) = ${formatRate(point.hazard, "scientific")} — H(t) = ${point.cumulativeHazard.toFixed(4)}`,
      })),
    ];
    onReportChange?.(rows);
  }, [analysis, onReportChange, record.options.confidence]);

  function updateOptions(patch: Partial<WeibullOptions>) {
    setRecord(current => ({ ...current, options: { ...current.options, ...patch } }));
  }

  function updatePoint(id: string, patch: Partial<WeibullDataPoint>) {
    setRecord(current => ({ ...current, points: current.points.map(point => point.id === id ? { ...point, ...patch } : point) }));
  }

  function addPoint() {
    setRecord(current => {
      const last = current.points.at(-1);
      const time = Math.max(1, Math.round((last?.time ?? 0) + 10));
      return { ...current, points: [...current.points, { id: crypto.randomUUID(), time, quantity: 1, suspended: false }] };
    });
  }

  function removePoint(id: string) {
    setRecord(current => ({ ...current, points: current.points.filter(point => point.id !== id) }));
  }

  /* ---------------------------------------------------------- material life */
  const material = record.material ?? { lrus: [], horizonYears: 10 };
  const [lifeRows, setLifeRows] = useState<WeibullMaterialLifeRow[]>([]);
  useEffect(() => {
    if (!hydrated || !material.lrus.length) { setLifeRows([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void evaluateMaterialRows(material.lrus, material.horizonYears, controller.signal)
        .then(payload => { if (!controller.signal.aborted) setLifeRows(payload.rows ?? []); })
        .catch(() => { if (!controller.signal.aborted) setLifeRows([]); });
    }, 60);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [material.lrus, material.horizonYears, hydrated]);
  const materialRows = useMemo(() => {
    const byId = new Map(lifeRows.map(row => [row.id, row]));
    return material.lrus.map<MaterialRow>(lru => {
      const computed = byId.get(lru.id);
      return {
        lru,
        library: computed?.library ?? materialByKey(lru.materialKey),
        life: computed?.life ?? EMPTY_MATERIAL_LIFE,
      };
    });
  }, [material.lrus, lifeRows, bootstrap]);
  function materialColumnValue(row: MaterialRow, key: string): string | number {
    switch (key) {
      case "component": return row.lru.component;
      case "material": return row.library?.material ?? "";
      case "eta": return row.lru.eta;
      case "beta": return row.lru.beta;
      case "fpmh": return formatRate(row.life.fpmh, "number");
      case "reliability": return row.life.reliability.toFixed(4);
      case "mtbf": return row.life.mtbfYears.toFixed(4);
      case "replaceAt": return row.lru.replaceAt;
      case "replacementReliability": return Number.isFinite(row.life.reliabilityAtReplace) ? `${row.life.reliabilityAtReplace.toFixed(0)}%` : "—";
      default: return "";
    }
  }
  const visibleMaterialRows = sortRowsBy(
    materialRows.filter((row) =>
      `${row.lru.component} ${row.library?.material ?? ""}`.toLowerCase().includes(materialQuery.trim().toLowerCase()) &&
      Object.entries(materialColumnFilters).every(([key, filter]) => excelFilterMatches(filter, materialColumnValue(row, key))),
    ),
    materialSort,
    materialColumnValue,
  );
  const totalFpmh = useMemo(() => materialRows.reduce((sum, row) => sum + (Number.isFinite(row.life.fpmh) ? row.life.fpmh : 0), 0), [materialRows]);
  const minMtbf = useMemo(() => {
    const values = materialRows.map(row => row.life.mtbfYears).filter(Number.isFinite);
    return values.length ? Math.min(...values) : Number.NaN;
  }, [materialRows]);
  const meanReliability = useMemo(() => {
    const values = materialRows.map(row => row.life.reliability).filter(Number.isFinite);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : Number.NaN;
  }, [materialRows]);

  function updateMaterial(patch: Partial<{ lrus: WeibullLru[]; horizonYears: number }>) {
    setRecord(current => ({ ...current, material: { ...(current.material ?? material), ...patch } }));
  }
  function updateLru(id: string, patch: Partial<WeibullLru>) {
    updateMaterial({ lrus: material.lrus.map(lru => lru.id === id ? { ...lru, ...patch } : lru) });
  }
  function selectMaterial(id: string, materialKey: string) {
    const library = materialByKey(materialKey);
    updateLru(id, library ? { materialKey, eta: library.eta, beta: library.beta, replaceAt: Math.round(library.eta * 0.75 * 10) / 10 } : { materialKey });
  }
  function addLru() {
    const library = materialLibrary[1] ?? materialLibrary[0];
    if (!library) return;
    updateMaterial({ lrus: [...material.lrus, { id: crypto.randomUUID(), component: `NEW LRU ${material.lrus.length + 1}`, materialKey: library.key, eta: library.eta, beta: library.beta, replaceAt: Math.round(library.eta * 0.75 * 10) / 10 }] });
  }
  function removeLru(id: string) {
    updateMaterial({ lrus: material.lrus.filter(lru => lru.id !== id) });
  }
  function loadMaterialExample() {
    updateMaterial({ lrus: bootstrap?.materialExample ?? [], horizonYears: 10 });
    setNotice("Loaded the indoor railway LRU table with the published material values.");
  }

  function loadExample(kind: "annexB" | "annexE" | "weibayes") {
    const example = bootstrap?.examples[kind];
    if (!example) return;
    setRecord(current => ({
      ...current,
      points: example,
      options: { ...current.options, method: kind === "weibayes" ? "weibayes" : "mrr", ...(kind === "weibayes" ? { assumedBeta: 5 } : {}) },
    }));
    setNotice(kind === "annexB"
      ? "Loaded the IEC 61649 Annex B censored sample: 20 failures and 20 suspensions."
      : kind === "annexE"
        ? "Loaded the IEC 61649 Annex E complete sample: 10 failure times."
        : "Loaded a small WeiBayes sample with a known shape parameter.");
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
  const saveName = saveTarget?.split("/").pop() || "Untitled Weibull";
  const confidence = record.options.confidence;

  return (
    <section className="weibull-workbench">
      <header className="weibull-toolbar">
        <div className="weibull-method-group" role="group" aria-label="Weibull view">
          <button type="button" className={view === "material" ? "active" : ""} onClick={() => setView("material")} title="LRU expected life by material">Material life</button>
          <button type="button" className={view === "life" ? "active" : ""} onClick={() => setView("life")} title="IEC 61649 failure-time analysis">Failure data</button>
        </div>

        {view === "material" ? <>
          <label className="weibull-inline-field">Quote at t
            <input type="number" min="1" step="1" value={material.horizonYears} onChange={event => updateMaterial({ horizonYears: Math.max(1, Number(event.target.value) || 1) })} title="Analysis horizon in years"/>
            <span>yrs</span>
          </label>
          <button type="button" className="weibull-button" onClick={addLru}><Icons.plus/><span>Add LRU</span></button>
          <button type="button" className="weibull-button" onClick={loadMaterialExample} title="Load the indoor railway example table">Example</button>
        </> : <>
        <div className="weibull-method-group" role="group" aria-label="Estimation method">
          {(["mrr", "mle", "weibayes"] as const).map(method => (
            <button key={method} type="button" className={record.options.method === method ? "active" : ""} onClick={() => updateOptions({ method })} title={METHOD_LABELS[method]}>
              {method === "mrr" ? "MRR" : method === "mle" ? "MLE" : "WeiBayes"}
            </button>
          ))}
        </div>

        <label className="weibull-inline-field">Regression
          <select value={record.options.regression} onChange={event => updateOptions({ regression: event.target.value as WeibullRegression })}>
            <option value="x-on-y">X on Y</option>
            <option value="y-on-x">Y on X</option>
          </select>
        </label>

        <label className="weibull-inline-field">Confidence
          <select value={String(record.options.confidence)} onChange={event => updateOptions({ confidence: Number(event.target.value) })}>
            <option value="0.632">63.2%</option>
            <option value="0.9">90%</option>
            <option value="0.95">95%</option>
            <option value="0.99">99%</option>
          </select>
        </label>

        {record.options.method === "weibayes" && (
          <label className="weibull-inline-field">Assumed β
            <input type="number" min="0.01" step="0.01" value={record.options.assumedBeta} onChange={event => updateOptions({ assumedBeta: Math.max(0.01, Number(event.target.value) || 0.01) })}/>
          </label>
        )}

        <label className="weibull-check">
          <input type="checkbox" checked={record.options.threeParameter} onChange={event => updateOptions({ threeParameter: event.target.checked })}/>
          <span>3-parameter (t₀)</span>
        </label>
        </>}

        <span className="weibull-toolbar-spacer"/>

        <button type="button" className="weibull-button" onClick={() => void saveNow()} disabled={saving} aria-busy={saving} data-action-state={saving ? "loading" : notice.startsWith("Saved") ? "success" : undefined}>
          <Icons.save/><span>{saving ? "Saving…" : "Save"}</span>
        </button>
        <button type="button" className="weibull-button primary" onClick={() => setSaveOpen(true)}>
          <Icons.download/><span>Save as</span>
        </button>
      </header>

      {notice && <div className="weibull-statusbar notice-only"><button type="button" className="weibull-notice" onClick={() => setNotice("")}>{notice}</button></div>}

      {view === "material" && <ModuleKpis
        ariaLabel="Material life headline figures"
        metrics={[
          { symbol: "N", name: "LRUs analysed", value: String(material.lrus.length), primary: true },
          { symbol: "λ FPMH", name: "Total failure rate", value: formatRate(totalFpmh, "number") },
          { symbol: "MTTF", name: "Shortest mean life", value: formatValue(minMtbf, 2), unit: "yr" },
          { symbol: "R", name: "Mean reliability", value: `${meanReliability.toFixed(2)}%`, primary: true },
        ]}
      />}

      {view === "material" ? (
        <div className="weibull-material-view">
          <section className="weibull-material-sheet">
            <header className="weibull-material-head">
              <div><strong>All LRUs — Weibull expected life</strong><span>Based on material expected life — indoor railway application</span></div>
              <label className="module-table-filter"><span>Filter LRUs</span><input value={materialQuery} onChange={event => setMaterialQuery(event.target.value)} placeholder="Component or material"/></label>
              <span className="weibull-material-horizon">FPMH and R(t) at t = {material.horizonYears} years</span>
            </header>
            <div className="weibull-material-scroll">
              <table className="weibull-material-table">
                <colgroup>
                  {materialColumnWidths.map((width, index) => <col key={`material-col-${index}`} style={{ width }}/>) }
                </colgroup>
                <thead>
                  <tr>
                    {["Sr.", "Component (LRU)", "Material type", "η (yr)", "β", `FPMH @ ${material.horizonYears} yr`, `R(t) % @ ${material.horizonYears} yr`, "MTTF (yr)", "Replacement age (yr)", "Reliability at replacement", ""].map((label, index) => <ResizableWeibullHeader
                      key={`material-heading-${index}`}
                      index={index}
                      width={materialColumnWidths[index]}
                      defaultWidth={MATERIAL_COLUMN_DEFAULTS[index]}
                      onResize={(column, width) => setMaterialColumnWidths(current => current.map((value, currentIndex) => currentIndex === column ? width : value))}
                      className={index >= 5 && index <= 7 ? "weibull-col-calc" : index === 8 || index === 9 ? "weibull-col-policy" : index === 10 ? "weibull-actions-head" : undefined}
                      ariaLabel={label || "Remove"}
                      filter={index >= 1 && index <= 9 ? (() => {
                        const key = MATERIAL_FILTER_KEYS[index - 1];
                        return {
                          value: materialColumnFilters[key] ?? "",
                          options: materialRows.map(row => String(materialColumnValue(row, key))),
                          onChange: (value: string) => setMaterialColumnFilters(current => ({ ...current, [key]: value })),
                          onSort: (direction: ExcelSortDirection) => setMaterialSort({ key, direction }),
                          numeric: MATERIAL_NUMERIC_KEYS.has(key),
                        };
                      })() : undefined}
                    >{label}</ResizableWeibullHeader>)}
                  </tr>
                </thead>
                <tbody>
                  {visibleMaterialRows.map(({ lru, library, life }, index) => (
                    <tr key={lru.id}>
                      <td className="weibull-material-index">{index + 1}</td>
                      <td><input value={lru.component} onChange={event => updateLru(lru.id, { component: event.target.value })} aria-label={`Component for row ${index + 1}`}/></td>
                      <td>
                        <select value={lru.materialKey} onChange={event => selectMaterial(lru.id, event.target.value)} aria-label={`Material for row ${index + 1}`}>
                          {materialLibrary.map(entry => <option key={entry.key} value={entry.key}>{entry.material}</option>)}
                        </select>
                      </td>
                      <td><input type="number" min="0.1" step="0.1" value={lru.eta} onChange={event => updateLru(lru.id, { eta: Math.max(0.1, Number(event.target.value) || 0.1) })} aria-label={`Eta for row ${index + 1}`}/></td>
                      <td><input type="number" min="0.1" step="0.1" value={lru.beta} onChange={event => updateLru(lru.id, { beta: Math.max(0.1, Number(event.target.value) || 0.1) })} aria-label={`Beta for row ${index + 1}`}/></td>
                      <td className="weibull-material-calc">{formatRate(life.fpmh, "number")}</td>
                      <td className="weibull-material-calc">{life.reliability.toFixed(4)}</td>
                      <td className="weibull-material-calc">{life.mtbfYears.toFixed(4)}</td>
                      <td className="weibull-material-policy">
                        <input type="number" min="0.1" step="0.1" value={lru.replaceAt} onChange={event => updateLru(lru.id, { replaceAt: Math.max(0.1, Number(event.target.value) || 0.1) })} title="Planned age for scheduled replacement." aria-label={`Planned replacement age for row ${index + 1}`}/>
                      </td>
                      <td className="weibull-material-policy weibull-replacement-reliability">{Number.isFinite(life.reliabilityAtReplace) ? `${life.reliabilityAtReplace.toFixed(0)}%` : "—"}</td>
                      <td className="weibull-actions-cell"><button type="button" className="weibull-row-delete" onClick={() => removeLru(lru.id)} aria-label={`Remove row ${index + 1}`}><Icons.trash/></button></td>
                    </tr>
                  ))}
                  {!visibleMaterialRows.length && <tr><td colSpan={11} className="weibull-table-empty">{materialRows.length ? "No LRUs match this filter." : "No LRUs yet. Add one or load the example table."}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="weibull-formula-reference">
            <div className="weibull-material-sheet-head"><span>•</span><strong>Weibull analysis — key formulas</strong></div>
            <div className="weibull-formula-grid">
              <div><b>Failure rate λ(t)</b><code>λ(t) = <span className="formula-fraction"><span>β</span><span>η</span></span> × (t / η)<sup>β−1</sup></code><p>Failures per year at time t</p></div>
              <div><b>Reliability R(t)</b><code>R(t) = e<sup>−(t / η)^β</sup></code><p>Probability of surviving to time t</p></div>
              <div><b>FPMH conversion</b><code>FPMH = h(t) / 8760 × 1,000,000</code><p>Convert instantaneous yearly hazard to failures per million hours</p></div>
              <div><b>MTTF</b><code>MTTF = η × Γ(1 + 1/β) &nbsp;[years]</code><p>Mean time to failure of the Weibull distribution</p></div>
              <div className="wide"><b>Where β (Beta) — shape parameter</b><p>β &gt; 1 indicates wear-out, β &lt; 1 indicates early failures, and β = 1 is exponential with a constant failure rate.</p></div>
              <div className="wide"><b>Where η (Eta) — scale parameter</b><p>Characteristic life in years. At t = η, R(t) = e<sup>−1</sup> ≈ 36.8%.</p></div>
            </div>
          </section>

          <section className="weibull-material-sheet">
            <div className="weibull-material-sheet-head"><strong>Beta (β) values used</strong><label className="module-table-filter"><span>Filter materials</span><input value={libraryQuery} onChange={event => setLibraryQuery(event.target.value)} placeholder="Material or failure mode"/></label></div>
            <div className="weibull-material-scroll">
              <table className="weibull-material-table weibull-library-table">
                <colgroup><col style={{ width: 40 }}/><col/><col style={{ width: 74 }}/><col style={{ width: 140 }}/><col style={{ width: 108 }}/><col style={{ width: 100 }}/><col/></colgroup>
                <thead><tr><th>Sr.</th><th><ExcelColumnFilter label="Material / component type" values={materialLibrary.map(entry => entry.material)} value={libraryColumnFilters.material ?? ""} onChange={value => setLibraryColumnFilters(current => ({ ...current, material: value }))} onSort={direction => setLibrarySort({ key: "material", direction })}/></th><th><ExcelColumnFilter label="β value" values={materialLibrary.map(entry => entry.beta)} value={libraryColumnFilters.beta ?? ""} onChange={value => setLibraryColumnFilters(current => ({ ...current, beta: value }))} numeric onSort={direction => setLibrarySort({ key: "beta", direction })}/></th><th><ExcelColumnFilter label="Failure mode" values={materialLibrary.map(entry => entry.failureMode)} value={libraryColumnFilters.failureMode ?? ""} onChange={value => setLibraryColumnFilters(current => ({ ...current, failureMode: value }))} onSort={direction => setLibrarySort({ key: "failureMode", direction })}/></th><th><ExcelColumnFilter label="Life range" values={materialLibrary.map(entry => entry.lifeRange)} value={libraryColumnFilters.lifeRange ?? ""} onChange={value => setLibraryColumnFilters(current => ({ ...current, lifeRange: value }))} onSort={direction => setLibrarySort({ key: "lifeRange", direction })}/></th><th><ExcelColumnFilter label="η used (years)" values={materialLibrary.map(entry => entry.eta)} value={libraryColumnFilters.eta ?? ""} onChange={value => setLibraryColumnFilters(current => ({ ...current, eta: value }))} numeric onSort={direction => setLibrarySort({ key: "eta", direction })}/></th><th><ExcelColumnFilter label="Reason" values={materialLibrary.map(entry => entry.reason)} value={libraryColumnFilters.reason ?? ""} onChange={value => setLibraryColumnFilters(current => ({ ...current, reason: value }))} onSort={direction => setLibrarySort({ key: "reason", direction })}/></th></tr></thead>
                <tbody>
                  {visibleLibrary.map((entry, index) => (
                    <tr key={entry.key}>
                      <td className="weibull-material-index">{index + 1}</td>
                      <td>{entry.material}</td>
                      <td className="weibull-material-calc">{entry.beta}</td>
                      <td>{entry.failureMode}</td>
                      <td>{entry.lifeRange}</td>
                      <td className="weibull-material-calc">{entry.eta}</td>
                      <td>{entry.reason}</td>
                    </tr>
                  ))}
                  {!visibleLibrary.length && <tr><td colSpan={7} className="weibull-table-empty">No materials match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
      <div className="weibull-layout">
        <aside className="weibull-input-panel">
          <div className="weibull-panel-head">
            <div><strong>Life data</strong><span>IEC 61649 Clause 7 — one row per distinct time</span></div>
            <div className="weibull-example-buttons" aria-label="Load an example data set">
              <button type="button" onClick={() => loadExample("annexE")} title="Complete data, IEC 61649 Annex E">Annex E</button>
              <button type="button" onClick={() => loadExample("annexB")} title="Singly censored data, IEC 61649 Annex B">Annex B</button>
              <button type="button" onClick={() => loadExample("weibayes")} title="Known-shape sample">WeiBayes</button>
            </div>
          </div>

          <div className="weibull-table-filter" role="search" aria-label="Filter life data">
            <label>Find<input value={lifeFilter.query} onChange={event => setLifeFilter(current => ({ ...current, query: event.target.value }))} placeholder="Time or quantity"/></label>
            <label>Status<select value={lifeFilter.status} onChange={event => setLifeFilter(current => ({ ...current, status: event.target.value }))}><option value="all">All</option><option value="failure">Failure</option><option value="suspended">Suspended</option></select></label>
            <button type="button" onClick={() => setLifeFilter({ query: "", status: "all" })}>Clear</button>
          </div>

          <div className="weibull-table-scroll">
            <table className="weibull-data-table">
              <colgroup>{lifeDataColumnWidths.map((width, index) => <col key={`life-data-col-${index}`} style={{ width }}/>)}</colgroup>
              <thead>
                <tr>{["#", "Time t", "Qty", "Status", ""].map((label, index) => <ResizableWeibullHeader
                  key={`life-data-heading-${index}`}
                  index={index}
                  width={lifeDataColumnWidths[index]}
                  defaultWidth={LIFE_DATA_COLUMN_DEFAULTS[index]}
                  onResize={(column, width) => setLifeDataColumnWidths(current => current.map((value, currentIndex) => currentIndex === column ? width : value))}
                  ariaLabel={label || "Remove"}
                >{index === 1 ? <ExcelColumnFilter label={label} values={record.points.map(point => point.time)} value={lifeTimeFilter} onChange={setLifeTimeFilter} numeric onSort={direction => setLifeSort({ key: "time", direction })}/> : index === 2 ? <ExcelColumnFilter label={label} values={record.points.map(point => point.quantity)} value={lifeQtyFilter} onChange={setLifeQtyFilter} numeric onSort={direction => setLifeSort({ key: "quantity", direction })}/> : index === 3 ? <ExcelColumnFilter label={label} values={["Failure", "Suspended"]} value={lifeStatusFilter} onChange={setLifeStatusFilter} onSort={direction => setLifeSort({ key: "status", direction })}/> : label}</ResizableWeibullHeader>)}</tr>
              </thead>
              <tbody>
                {filteredLifePoints.map((point, index) => (
                  <tr key={point.id} className={point.suspended ? "suspended" : ""}>
                    <td className="row-index">{index + 1}</td>
                    <td><input type="number" min="0" step="any" value={Number.isFinite(point.time) ? point.time : ""} onChange={event => updatePoint(point.id, { time: Number(event.target.value) })} aria-label={`Time for row ${index + 1}`}/></td>
                    <td><input type="number" min="1" step="1" value={point.quantity} onChange={event => updatePoint(point.id, { quantity: Math.max(1, Math.round(Number(event.target.value) || 1)) })} aria-label={`Quantity for row ${index + 1}`}/></td>
                    <td>
                      <select className={point.suspended ? "status-suspended" : "status-failure"} value={point.suspended ? "suspended" : "failure"} onChange={event => updatePoint(point.id, { suspended: event.target.value === "suspended" })} aria-label={`Status for row ${index + 1}`}>
                        <option value="failure">Failure</option>
                        <option value="suspended">Suspended</option>
                      </select>
                    </td>
                    <td><button type="button" className="weibull-row-delete" onClick={() => removePoint(point.id)} aria-label={`Remove row ${index + 1}`}><Icons.trash/></button></td>
                  </tr>
                ))}
                {!filteredLifePoints.length && <tr><td colSpan={5} className="weibull-table-empty">{record.points.length ? "No life data matches this filter." : "No life data yet. Add a row or load an example."}</td></tr>}
              </tbody>
            </table>
          </div>

          <button type="button" className="weibull-add-row" onClick={addPoint}><Icons.plus/><span>Add life</span></button>

          <div className="weibull-input-footer">
            <label>Mission times
              <input value={missionInput} onChange={event => setMissionInput(event.target.value)} placeholder="e.g. 1000, 5000, 10000"/>
            </label>
            <p>Comma-separated times used for the reliability table. Enter 0 to include the start of life.</p>
          </div>
        </aside>

        <div className="weibull-main">
          <section className="weibull-plot-panel">
            <div className="weibull-panel-head">
              <div><strong>Weibull probability plot</strong><span>ln(t − t₀) against ln[−ln(1 − F)] — Benard median ranks</span></div>
              <span className={`weibull-method-badge ${record.options.method}`}>{record.options.method.toUpperCase()}</span>
            </div>
            <WeibullPlot analysis={analysis} suspendedTimes={suspendedTimes}/>
          </section>

          <section className="weibull-results-panel">
            {analysis.ok ? (
              <>
                <div className="weibull-result-cards">
                  <article className="weibull-result-card primary">
                    <span>Shape β</span>
                    <strong>{analysis.beta.toFixed(4)}</strong>
                    <small>{formatInterval(analysis.betaCi, confidence)}</small>
                  </article>
                  <article className="weibull-result-card primary">
                    <span>Scale η</span>
                    <strong>{formatValue(analysis.eta)}</strong>
                    <small>{formatInterval(analysis.etaCi, confidence, analysis.method === "weibayes")}</small>
                  </article>
                  {analysis.t0 > 0 && (
                    <article className="weibull-result-card">
                      <span>Location t₀</span>
                      <strong>{formatValue(analysis.t0)}</strong>
                      <small>failure-free life</small>
                    </article>
                  )}
                  <article className="weibull-result-card">
                    <span>MTTF</span>
                    <strong>{formatValue(analysis.mttf)}</strong>
                    <small>Eq. 19</small>
                  </article>
                  <article className="weibull-result-card">
                    <span>B10 life</span>
                    <strong>{formatValue(analysis.bLives.find(entry => entry.label === "B10")?.value ?? Number.NaN)}</strong>
                    <small>Eq. 20</small>
                  </article>
                  <article className="weibull-result-card">
                    <span>Plot fit r²</span>
                    <strong>{analysis.r2.toFixed(4)}</strong>
                    <small>{METHOD_LABELS[analysis.method]}</small>
                  </article>
                </div>

                <div className={`weibull-regime ${analysis.regime}`}>
                  <span className={`weibull-regime-chip ${analysis.regime}`}>{analysis.regimeLabel}</span>
                  <p>{analysis.regimeDescription}</p>
                </div>

                <div className="weibull-result-grid">
                  <section className="weibull-table-card">
                    <h3>B-lives — Eq. 20</h3>
                    <table>
                      <thead><tr><th>Percentile</th><th>Life</th><th>F(t)</th></tr></thead>
                      <tbody>
                        {analysis.bLives.map(entry => (
                          <tr key={entry.label}><td>{entry.label}</td><td>{formatValue(entry.value)}</td><td>{(entry.p * 100).toFixed(1)}%</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </section>

                  <section className="weibull-table-card">
                    <h3>Reliability at mission time</h3>
                    {analysis.reliability.length ? (
                      <table>
                        <thead><tr><th>t</th><th>R(t)</th><th>h(t)</th><th>H(t)</th></tr></thead>
                        <tbody>
                          {analysis.reliability.map(point => (
                            <tr key={point.time}>
                              <td>{formatValue(point.time)}</td>
                              <td>{(point.reliability * 100).toFixed(4)}%</td>
                              <td>{formatRate(point.hazard, "scientific")}</td>
                              <td>{point.cumulativeHazard.toFixed(4)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : <p className="weibull-table-note">Enter one or more mission times to calculate R(t), h(t) and H(t).</p>}
                  </section>
                </div>

                {analysis.warnings.length > 0 && (
                  <div className="weibull-warnings" role="status">
                    <strong>Model checks</strong>
                    <ul>{analysis.warnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul>
                  </div>
                )}

                <details className="weibull-method-note">
                  <summary>Method and formulas used</summary>
                  <p><b>{METHOD_LABELS[analysis.method]}.</b>{" "}
                    {analysis.method === "mrr"
                      ? "A straight line is fitted to the median-rank points using Benard plotting positions (Eq. 6) and adjusted ranks for suspensions (Eq. 7). X-on-Y minimises horizontal deviations; Y-on-X minimises vertical deviations. MRR is preferred for small samples and low percentiles (Clause 11)."
                      : analysis.method === "mle"
                        ? "The shape parameter solves the maximum-likelihood equation (Eq. 17) and the scale follows from Eq. 18. MLE is intended for singly censored samples with at least 10 relevant failures; parameter intervals use the observed Fisher information and are approximate."
                        : "The shape parameter is fixed from prior knowledge and the scale η follows from the WeiBayes equation (Eq. 48). With zero failures, η uses the fictitious failure count from Clause 12.3 and is reported as a lower-bound estimate."}
                  </p>
                  <p>B-lives use t(F) = t₀ + η × [−ln(1 − F)]<sup>1/β</sup> (Eq. 20). MTTF uses t₀ + η × Γ(1 + 1/β) (Eq. 19). The reliability function is R(t) = exp&#123;−[(t − t₀)/η]<sup>β</sup>&#125; and the hazard is h(t) = (β/η) × [(t − t₀)/η]<sup>β − 1</sup> (Eqs. 2–3).</p>
                  <p>Plotting bounds are Beta-binomial intervals (Eqs. 39–40) at the 5% and 95% plotting positions. Parameter intervals are approximate and should be interpreted with the sample size, number of failures and censoring pattern in mind.</p>
                </details>
              </>
            ) : (
              <div className="weibull-empty">
                <strong>No Weibull result</strong>
                <p>{analysis.error}</p>
              </div>
            )}
          </section>
        </div>
      </div>
      )}

      <SaveDialog
        open={saveOpen}
        kind="weibull"
        defaultFolder={saveFolder}
        defaultName={saveName}
        data={snapshot()}
        onClose={() => setSaveOpen(false)}
        onSaved={handleSaved}
      />
    </section>
  );
}
