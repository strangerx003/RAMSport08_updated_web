"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icons } from "@/lib/icons";
import {
  fmecaRiskFromMatrix,
  fmecaRowRates as fmecaModeRates,
  frequencyFromRate,
  isBlankFmecaRow as isBlankFmecaMode,
  newClientId,
  normalizeFmecaFrequency as normalizeFrequency,
  normalizeFmecaSeverity as normalizeSeverity,
  type FmecaAnalysis,
  type FmecaBootstrap,
  type FmecaFrequency,
  type FmecaItemRecord,
  type FmecaItemResult,
  type FmecaMode,
  type FmecaModeRecord,
  type FmecaModeResult,
  type FmecaSeverity,
  type En50126RiskLevel,
} from "@/lib/analysis-types";
import { isFmecaDocument, readFmeca, saveFmeca, REGISTER_UPDATED_EVENT, type FmecaDocument, type Asset } from "@/data/workspace";
import { loadDocument, queueDocumentSave, saveDocument } from "@/services/documents/client";
import { readSaveLocations } from "@/services/documents/save-locations";
import { postCalculation } from "@/services/calculations/client";
import { loadAnalysisBootstrap } from "@/services/calculations/bootstrap";
import { loadProjectRegister } from "@/services/documents/project-register";
import SaveDialog from "@/components/documents/SaveDialog";
import type { ExportRow } from "@/components/reporting/ExportDialog";
import { notifyError } from "@/lib/notify";
import { ExcelColumnFilter, excelFilterMatches, sortRowsBy, type ExcelSortState } from "@/components/ui/excel-column-filter";
import { formatRate, type RateDisplayMode } from "@/lib/rate-format";
import { RateFormatToggle, RateInput, useRateDisplay } from "@/components/ui/rate-format-toggle";
import { EN50126_FREQUENCIES, EN50126_SEVERITIES, EN50126_RISK_MATRIX } from "@/engine/en50126";

const DEFAULT_MISSION_TIME = 1;
type FailureRateUnit = "lambda" | "fpmh";

function formatMetric(value: number | null, fractionDigits = 4) {
  if (value === null || !Number.isFinite(value)) return "—";
  const magnitude = Math.abs(value);
  if (magnitude !== 0 && (magnitude < 0.0001 || magnitude >= 1e9)) return value.toExponential(3);
  return value.toLocaleString("en-GB", { maximumFractionDigits: fractionDigits });
}

function displayRateValue(lambdaP: number, unit: FailureRateUnit): number {
  return unit === "lambda" ? lambdaP * 1e-6 : lambdaP;
}

/** FMECA mixes λ and FPMH: λ always stays scientific, FPMH always a number. */
function fmecaRateMode(unit: FailureRateUnit, displayMode: "scientific" | "number" = "scientific"): "scientific" | "number" {
  return unit === "lambda" ? displayMode : "number";
}

type FmecaWorksheetMode = FmecaModeRecord & { riskLevel?: En50126RiskLevel };

type FmecaColumnGroupKey = "failureEffect" | "riskLevel";
type FmecaColumnTone = "id" | "component" | "mode" | "cause";

type FmecaColumn = {
  key: string;
  label: string;
  /** Visible heading when it differs from the full filter/export label. */
  heading?: string;
  group?: FmecaColumnGroupKey;
  tone?: FmecaColumnTone;
  width: number;
  scope: "item" | "mode";
  /** Sub-heading qualifier shown for grouped Failure Effect columns. */
  qualifier?: "Reliability" | "Safety";
  numeric?: boolean;
  itemValue?: (item: FmecaItemRecord) => string | number;
  modeValue?: (item: FmecaItemRecord, mode: FmecaWorksheetMode, unit: FailureRateUnit, displayMode?: RateDisplayMode) => string | number;
};

const FMECA_GROUP_LABELS: Record<FmecaColumnGroupKey, string> = {
  failureEffect: "Failure Effect",
  riskLevel: "Risk Level",
};

/* Exact FMECA worksheet column set matching the project template.
   Failure rate defaults to λ (failures/hr, no unit suffix); clicking the unit
   badge in the header toggles display/entry between λ and FPMH. */
const FMECA_COLUMNS: FmecaColumn[] = [
  { key: "failureId", label: "Failure ID [No]", width: 112, scope: "mode", tone: "id", modeValue: (_item, mode) => mode.failureId ?? "" },
  { key: "component", label: "Component", width: 150, scope: "item", tone: "component", itemValue: item => item.item },
  { key: "partNumber", label: "Part Number", width: 108, scope: "item", itemValue: item => item.reference },
  { key: "function", label: "Function", width: 128, scope: "item", itemValue: item => item.function ?? "" },
  { key: "failureMode", label: "Failure Mode", width: 136, scope: "mode", tone: "mode", modeValue: (_item, mode) => mode.failureMode },
  { key: "cause", label: "Failure Cause", width: 136, scope: "mode", tone: "cause", modeValue: (_item, mode) => mode.cause },
  { key: "localEffect", label: "Failure Effect — Reliability — Local", heading: "Local", qualifier: "Reliability", group: "failureEffect", width: 104, scope: "mode", modeValue: (_item, mode) => mode.localEffect },
  { key: "trainServiceEffect", label: "Failure Effect — Reliability — Train - Service", heading: "Train - Service", qualifier: "Reliability", group: "failureEffect", width: 124, scope: "mode", modeValue: (_item, mode) => mode.nextEffect },
  { key: "trainSafetyEffect", label: "Failure Effect — Safety — Train Safety", heading: "Train Safety", qualifier: "Safety", group: "failureEffect", width: 118, scope: "mode", modeValue: (_item, mode) => mode.endEffect },
  { key: "componentRate", label: "Component Failure Rate [FPMH]", width: 112, scope: "mode", numeric: true, modeValue: (_item, mode, unit, displayMode) => isBlankFmecaMode(mode) ? "" : formatRate(displayRateValue(mode.lambdaP, unit), fmecaRateMode(unit, displayMode)) },
  { key: "totalRate", label: "Total Failure Rate [Rate × Qty]", width: 126, scope: "mode", numeric: true, modeValue: (item, mode, unit, displayMode) => isBlankFmecaMode(mode) ? "" : formatRate(displayRateValue(fmecaModeRates(item.quantity ?? 1, mode).totalFailureRate, unit), fmecaRateMode(unit, displayMode)) },
  { key: "mtbf", label: "MTBF [h]", width: 92, scope: "mode", numeric: true, modeValue: (item, mode) => isBlankFmecaMode(mode) ? "" : formatMetric(fmecaModeRates(item.quantity ?? 1, mode).mtbf, 2) },
  { key: "failureModePercent", label: "Failure Mode Failure Ratio", width: 134, scope: "mode", numeric: true, modeValue: (_item, mode) => isBlankFmecaMode(mode) ? "" : formatMetric(mode.alpha, 4) },
  { key: "failureModeRate", label: "Total Failure Rate of Failure Mode", width: 118, scope: "mode", numeric: true, modeValue: (item, mode, unit, displayMode) => isBlankFmecaMode(mode) ? "" : formatRate(displayRateValue(fmecaModeRates(item.quantity ?? 1, mode).failureModeRate, unit), fmecaRateMode(unit, displayMode)) },
  { key: "severity", label: "Risk Level — Safety Severity", heading: "Safety Severity", group: "riskLevel", width: 132, scope: "mode", modeValue: (_item, mode) => isBlankFmecaMode(mode) ? "" : severityLabel(mode.severity) },
  { key: "frequency", label: "Risk Level — Frequency", heading: "Frequency", group: "riskLevel", width: 132, scope: "mode", modeValue: (_item, mode) => isBlankFmecaMode(mode) ? "" : frequencyLabel(mode.probability) },
  { key: "riskBeforeMitigation", label: "Risk Level — Risk", heading: "Risk", group: "riskLevel", width: 92, scope: "mode", modeValue: (_item, mode) => isBlankFmecaMode(mode) ? "" : riskLabel(mode.riskLevel ?? fmecaRiskFromMatrix(normalizeSeverity(mode.severity), normalizeFrequency(mode.probability), null)) },
  { key: "failurePrevention", label: "Prevention / Mitigating Measures", heading: "Prevention / Mitigating Measures", width: 170, scope: "mode", modeValue: (_item, mode) => mode.compensating },
  { key: "detection", label: "Failure Detection", heading: "Failure Detection", width: 150, scope: "mode", modeValue: (_item, mode) => mode.detection },
  { key: "serviceCategory", label: "Reliability Classification", heading: "Reliability Classification", width: 150, scope: "mode", modeValue: (_item, mode) => mode.serviceCategory ?? "" },
  { key: "remarks", label: "Remarks", width: 140, scope: "mode", modeValue: (_item, mode) => mode.remarks },
];
const ACTION_COLUMN_WIDTH = 52;
const FMECA_COLUMN_WIDTHS = [...FMECA_COLUMNS.map(column => column.width), ACTION_COLUMN_WIDTH];
const FMECA_TOTAL_COLUMNS = FMECA_COLUMNS.length + 1;

type FmecaHeaderGroupEntry =
  | { kind: "column"; column: FmecaColumn; index: number }
  | { kind: "group"; group: FmecaColumnGroupKey; span: number };

const FMECA_HEADER_GROUPS: FmecaHeaderGroupEntry[] = (() => {
  const counts = new Map<FmecaColumnGroupKey, number>();
  for (const column of FMECA_COLUMNS) {
    if (column.group) counts.set(column.group, (counts.get(column.group) ?? 0) + 1);
  }
  const entries: FmecaHeaderGroupEntry[] = [];
  const seen = new Set<FmecaColumnGroupKey>();
  FMECA_COLUMNS.forEach((column, index) => {
    if (!column.group) {
      entries.push({ kind: "column", column, index });
      return;
    }
    if (seen.has(column.group)) return;
    seen.add(column.group);
    entries.push({ kind: "group", group: column.group, span: counts.get(column.group) ?? 1 });
  });
  return entries;
})();

const COMPUTED_COLUMN_KEYS = new Set(["totalRate", "mtbf", "failureModeRate"]);
const RATE_FILTER_COLUMNS = ["componentRate", "totalRate", "failureModeRate"] as const;
const RISK_COLUMN_KEYS = new Set(["severity", "frequency", "riskBeforeMitigation"]);

function fmecaHeaderClass(column: FmecaColumn, index: number) {
  return [
    "fmeca-head-cell",
    column.tone ? `fmeca-tone-${column.tone}` : "",
    column.group ? `fmeca-subhead fmeca-subhead-${column.group}` : "",
    COMPUTED_COLUMN_KEYS.has(column.key) ? "fmeca-head-calc" : "",
    index === 0 ? "sticky-col" : "",
  ].filter(Boolean).join(" ");
}
const MIN_COLUMN_WIDTH = 44;
const MAX_COLUMN_WIDTH = 520;

type ResizableHeaderProps = {
  children?: ReactNode;
  className?: string;
  index: number;
  width: number;
  rowSpan?: number;
  onResize: (index: number, width: number) => void;
  ariaLabel?: string;
};

function ResizableHeader({ children, className, index, width, rowSpan, onResize, ariaLabel }: ResizableHeaderProps) {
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

  return <th className={className} aria-label={ariaLabel} rowSpan={rowSpan} scope="col">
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

function formatFmecaId(sequenceNumber: number): string {
  return `FMECA-${String(sequenceNumber).padStart(3, "0")}`;
}

function nextSyncedFmecaStart(items: FmecaItemRecord[]): number {
  let max = 0;
  for (const item of items) {
    for (const mode of item.modes) {
      const match = /^FMECA-(\d+)$/i.exec((mode.failureId ?? "").trim());
      if (match) {
        const value = Number(match[1]);
        if (Number.isInteger(value) && value > max) max = value;
      }
    }
  }
  return max + 1;
}

/**
 * Blank worksheet row used for manual insertion. Every field — including
 * Failure ID — starts empty so the user enters values as needed.
 */
function blankModeRecord(): FmecaModeRecord {
  return {
    id: newClientId("fmeca"),
    failureId: "",
    failureMode: "",
    cause: "",
    missionPhase: "Mission",
    localEffect: "",
    nextEffect: "",
    endEffect: "",
    detection: "",
    compensating: "",
    maintenance: "",
    correctiveAction: "",
    serviceCategory: "",
    severity: "S3",
    severityAfterMitigation: "S3",
    frequencyAfterMitigation: "remote",
    probability: "remote",
    remarks: "",
    beta: 0,
    alpha: 0,
    lambdaP: 0,
    time: 1,
  };
}

function blankItemRecord(assetId?: string): FmecaItemRecord {
  return {
    id: newClientId("fmeca"),
    ...(assetId ? { assetId } : {}),
    subsystem: "",
    reference: "",
    item: "",
    function: "",
    modes: [blankModeRecord()],
  };
}

function seedFromAsset(asset: Asset, index: number): FmecaItemRecord {
  const lambdaP = Number.isFinite(asset.lambda) && asset.lambda > 0
    ? Number((asset.lambda * 1e6).toPrecision(12))
    : 0;
  return {
    id: newClientId("fmeca"),
    assetId: asset.id,
    subsystem: asset.system ?? "",
    reference: asset.tag ?? "",
    item: asset.description ?? "",
    quantity: Number.isFinite(asset.qty) && asset.qty > 0 ? asset.qty : undefined,
    function: "",
    modes: [{
      ...blankModeRecord(),
      failureId: formatFmecaId(index),
      probability: lambdaP > 0 ? frequencyFromRate(asset.lambda) : "remote",
      lambdaP,
      time: Number.isFinite(asset.mission) && asset.mission > 0 ? asset.mission : DEFAULT_MISSION_TIME,
    }],
  };
}

function hasWorksheetData(items: FmecaItemRecord[]): boolean {
  return items.some(item => {
    const hasItemFields = Boolean(
      item.subsystem?.trim() ||
      item.reference?.trim() ||
      item.item?.trim() ||
      item.function?.trim() ||
      (typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity > 0)
    );
    if (hasItemFields) return true;
    return item.modes.some(mode => Boolean(mode.failureId?.trim()) || !isBlankFmecaMode(mode));
  });
}

/** Older Data Register syncs seeded placeholder defaults; reset those shells.
 *  Rows where the engineer already entered anything are left untouched. */
function isUntouchedRegisterSeed(item: FmecaItemRecord) {
  if (!item.assetId || item.modes.length !== 1) return false;
  const mode = item.modes[0];
  return !item.function?.trim() &&
    mode.failureMode === "Failure to operate" &&
    mode.detection === "Built-in test" &&
    !mode.cause.trim() &&
    !mode.localEffect.trim() &&
    !mode.nextEffect.trim() &&
    !mode.endEffect.trim() &&
    !(mode.compensating ?? "").trim() &&
    !(mode.maintenance ?? "").trim() &&
    !(mode.serviceCategory ?? "").trim() &&
    !(mode.correctiveAction ?? "").trim() &&
    !(mode.remarks ?? "").trim();
}

function normalizeMode(mode: FmecaModeRecord): FmecaModeRecord {
  const blank = isBlankFmecaMode(mode);
  const text = (value: string | undefined) => value ?? "";
  return {
    ...mode,
    failureId: text(mode.failureId),
    failureMode: text(mode.failureMode),
    cause: text(mode.cause),
    missionPhase: mode.missionPhase || "Mission",
    localEffect: text(mode.localEffect),
    nextEffect: text(mode.nextEffect),
    endEffect: text(mode.endEffect),
    detection: text(mode.detection),
    compensating: text(mode.compensating),
    maintenance: text(mode.maintenance),
    correctiveAction: text(mode.correctiveAction),
    serviceCategory: text(mode.serviceCategory),
    remarks: text(mode.remarks),
    severity: normalizeSeverity(String(mode.severity)),
    probability: normalizeFrequency(String(mode.probability)),
    beta: Number.isFinite(Number(mode.beta)) ? Number(mode.beta) : blank ? 0 : 1,
    alpha: Number.isFinite(Number(mode.alpha)) ? Number(mode.alpha) : blank ? 0 : 1,
    lambdaP: Number.isFinite(Number(mode.lambdaP)) ? Number(Number(mode.lambdaP).toPrecision(12)) : blank ? 0 : 1,
    time: Number.isFinite(Number(mode.time)) && Number(mode.time) > 0 ? Number(mode.time) : 1,
  };
}

const FALLBACK_SEVERITY_SHORT: Record<FmecaSeverity, string> = { S1: "Catastrophic", S2: "Critical", S3: "Marginal", S4: "Minor", S5: "Negligible" };
const FALLBACK_FREQUENCY_SHORT: Record<FmecaFrequency, string> = {
  frequent: "Frequent",
  probable: "Probable",
  occasional: "Occasional",
  remote: "Remote",
  improbable: "Improbable",
  "highly-improbable": "Highly improbable",
};
const FALLBACK_RISK_LABEL: Record<En50126RiskLevel, string> = {
  intolerable: "Intolerable",
  undesirable: "Undesirable",
  tolerable: "Tolerable",
  negligible: "Negligible",
};

function severityLabel(value: FmecaSeverity) {
  return FALLBACK_SEVERITY_SHORT[value] ?? value;
}

function frequencyLabel(value: FmecaFrequency) {
  return FALLBACK_FREQUENCY_SHORT[value] ?? value;
}

function riskLabel(value: En50126RiskLevel) {
  return FALLBACK_RISK_LABEL[value] ?? value;
}

type Props = {
  documentPath?: string;
  onReportChange?: (rows: ExportRow[]) => void;
  onModeChange?: (mode: FmecaMode) => void;
};

export default function FmecaWorkbench({ documentPath, onReportChange, onModeChange }: Props) {
  const [bootstrap, setBootstrap] = useState<FmecaBootstrap | null>(null);
  const [record, setRecord] = useState<FmecaDocument>(() => defaultDocument());
  const [register, setRegister] = useState<Asset[]>([]);
  const [registerSource, setRegisterSource] = useState("Loading Data Register…");
  const [registerLoading, setRegisterLoading] = useState(true);
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [syncChoiceOpen, setSyncChoiceOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState("");
  const [tableQuery, setTableQuery] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [tableSort, setTableSort] = useState<ExcelSortState>(null);
  const [rateUnit, setRateUnit] = useState<FailureRateUnit>("lambda");
  const rateDisplay = useRateDisplay("lambda");
  const [columnWidths, setColumnWidths] = useState(FMECA_COLUMN_WIDTHS);
  const hydratedPath = useRef<string | null>(null);
  const severities = bootstrap?.severities ?? [];
  const frequencies = bootstrap?.frequencies ?? [];
  const riskMatrix = bootstrap?.riskMatrix ?? null;
  const severityLabel = (value: FmecaSeverity) => bootstrap?.severities.find(entry => entry.value === value)?.short ?? FALLBACK_SEVERITY_SHORT[value] ?? value;
  const frequencyLabel = (value: FmecaFrequency) => bootstrap?.frequencies.find(entry => entry.value === value)?.short ?? FALLBACK_FREQUENCY_SHORT[value] ?? value;
  const riskLabel = (value: En50126RiskLevel) => bootstrap?.riskLevels.find(entry => entry.value === value)?.label ?? FALLBACK_RISK_LABEL[value] ?? value;

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    void loadAnalysisBootstrap<FmecaBootstrap>("fmeca")
      .then(payload => { if (active) setBootstrap(payload); })
      .catch(() => { if (active) setNotice("Unable to load FMECA metadata."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    const apply = (next: FmecaDocument) => {
      setRecord({
        ...next,
        options: { missionTime: Number(next.options?.missionTime) || DEFAULT_MISSION_TIME },
        items: next.items.map(item => {
          if (isUntouchedRegisterSeed(item)) {
            const blank = blankItemRecord(item.assetId);
            return { ...blank, id: item.id, assetId: item.assetId };
          }
          const quantity = Number(item.quantity);
          const hasQuantity = typeof item.quantity === "number" && Number.isFinite(quantity) && quantity >= 0;
          return {
            ...item,
            subsystem: item.subsystem ?? "",
            quantity: hasQuantity ? quantity : undefined,
            function: item.function ?? "",
            modes: item.modes.map(mode => normalizeMode(mode)),
          };
        }),
      });
    };

    void (async () => {
      if (!documentPath) {
        const saved = await readFmeca();
        if (!active) return;
        apply(saved ?? defaultDocument());
        hydratedPath.current = "";
        setHydrated(true);
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations.fmeca;
        if (typeof remembered !== "string" || !remembered) return;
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

  function replaceWithRegister(current: FmecaDocument, assets: Asset[]): FmecaDocument {
    return { ...current, items: assets.map((asset, index) => seedFromAsset(asset, index + 1)) };
  }

  function appendFromRegister(current: FmecaDocument, assets: Asset[]): FmecaDocument {
    const startIndex = nextSyncedFmecaStart(current.items);
    const appended = assets.map((asset, index) => seedFromAsset(asset, startIndex + index));
    return { ...current, items: [...current.items, ...appended] };
  }

  const [analysis, setAnalysis] = useState<FmecaAnalysis | null>(null);
  const [riskMatrixOpen, setRiskMatrixOpen] = useState(false);

  useEffect(() => {
    if (!hydrated || registerLoading) return;
    const controller = new AbortController();
    // NOTE: Removed setAnalysis(null) to prevent full-page remount on
    // severity/frequency selection. The prior analysis is retained during
    // recalculation so the table DOM and focus are not replaced. The
    // calculation is triggered by the dependency array; when items truly
    // change (add/remove), a fresh analysis is obtained. When severity/frequency
    // is edited in-place, the existing analysis stays active and the table
    // updates in-place without reflash.
    const timer = window.setTimeout(() => {
      void postCalculation<FmecaAnalysis>("/api/calculate/fmeca", { items: record.items, options: { mode: record.mode, missionTime: record.options.missionTime } }, controller.signal)
        .then(result => { if (!controller.signal.aborted) setAnalysis(result); })
        .catch(() => { if (!controller.signal.aborted) setNotice("Unable to calculate FMECA analysis."); });
    }, 60);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [record.items, record.mode, record.options.missionTime, hydrated, registerLoading]);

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
        if (isBlankFmecaMode(mode)) continue;
        const rates = fmecaModeRates(result.item.quantity ?? 1, mode);
        const exportRisk = mode.riskLevel ?? fmecaRiskFromMatrix(normalizeSeverity(mode.severity), normalizeFrequency(mode.probability), riskMatrix);
        const row: ExportRow = {
          failureId: mode.failureId || "",
          component: result.item.item,
          partNumber: result.item.reference,
          function: result.item.function || "—",
          failureMode: mode.failureMode,
          cause: mode.cause || "—",
          localEffect: mode.localEffect || "—",
          trainServiceEffect: mode.nextEffect || "—",
          trainSafetyEffect: mode.endEffect || "—",
          componentRate: formatRate(displayRateValue(rates.componentRate, rateUnit), fmecaRateMode(rateUnit, rateDisplay.mode)),
          totalRate: formatRate(displayRateValue(rates.totalFailureRate, rateUnit), fmecaRateMode(rateUnit, rateDisplay.mode)),
          mtbf: formatMetric(rates.mtbf, 2),
          failureModePercent: formatMetric(mode.alpha, 4),
          failureModeRate: formatRate(displayRateValue(rates.failureModeRate, rateUnit), fmecaRateMode(rateUnit, rateDisplay.mode)),
          severity: `${mode.severity} — ${severityLabel(mode.severity)}`,
          frequency: frequencyLabel(mode.probability),
          riskBeforeMitigation: riskLabel(exportRisk),
          serviceCategory: mode.serviceCategory || "—",
          failurePrevention: mode.compensating || "—",
          detection: mode.detection || "—",
          remarks: mode.remarks || "—",
        };
        rows.push(row);
      }
    }
    onReportChange?.(rows);
  }, [analysis, onReportChange, rateUnit, rateDisplay.mode, riskMatrix]);

  useEffect(() => {
    onModeChange?.(record.mode);
  }, [record.mode, onModeChange]);

  useEffect(() => {
    setColumnFilters(current => {
      if (!RATE_FILTER_COLUMNS.some(key => Boolean(current[key]))) return current;
      const next = { ...current };
      for (const key of RATE_FILTER_COLUMNS) delete next[key];
      return next;
    });
  }, [rateUnit, rateDisplay.mode]);

  function updateOptions(patch: Partial<FmecaDocument["options"]>) {
    setRecord(current => ({ ...current, options: { ...current.options, ...patch } }));
  }

  function updateItem(id: string, patch: Partial<FmecaItemRecord>) {
    setRecord(current => ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...patch } : item) }));
  }

  function addItem() {
    setRecord(current => ({ ...current, items: [...current.items, blankItemRecord()] }));
  }

  function removeItem(id: string) {
    setRecord(current => ({ ...current, items: current.items.filter(item => item.id !== id) }));
  }

  function addMode(itemId: string) {
    setRecord(current => ({
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, modes: [...item.modes, blankModeRecord()] } : item),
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

  function syncRegister() {
    if (registerLoading) { notifyError("The Data Register is still loading.", "Try again in a moment."); return; }
    if (!register.length) { notifyError("The Data Register is empty.", "Add components there first."); return; }
    if (hasWorksheetData(record.items)) {
      setSyncChoiceOpen(true);
      return;
    }
    setRecord(current => replaceWithRegister(current, register));
    setNotice(`Synced ${register.length} item${register.length === 1 ? "" : "s"} from the Data Register (FMECA-001 to FMECA-${String(register.length).padStart(3, "0")}).`);
  }

  function applySyncReplace() {
    setRecord(current => replaceWithRegister(current, register));
    setSyncChoiceOpen(false);
    setNotice(`Replaced existing rows and synced ${register.length} item${register.length === 1 ? "" : "s"} from the Data Register (FMECA-001 to FMECA-${String(register.length).padStart(3, "0")}).`);
  }

  function applySyncAppend() {
    const startIndex = nextSyncedFmecaStart(record.items);
    const endIndex = startIndex + register.length - 1;
    setRecord(current => appendFromRegister(current, register));
    setSyncChoiceOpen(false);
    setNotice(`Added ${register.length} synced item${register.length === 1 ? "" : "s"} after existing rows (${formatFmecaId(startIndex)} to ${formatFmecaId(endIndex)}).`);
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

  function resizeColumn(visibleIndex: number, width: number) {
    setColumnWidths(current => current.map((value, index) => index === visibleIndex ? width : value));
  }

  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  if (!analysis) {
    // Render the table skeleton while analysis is pending (initial mount < 60ms).
    // We do NOT return a full-page placeholder that remounts the table — instead
    // the table framework is kept in place and analysis populates shortly via the
    // debounced postCalculation. This prevents the FMECA reflash on severity/frequency
    // edits that was the root cause of this issue.
    return (
      <section className="fmeca-workbench">
        <div className="fmeca-layout">
          <div className="fmeca-main">
            <div className="fmeca-toolrow">
              <label className="module-table-filter"><span>Filter items</span><input value={tableQuery} onChange={event => setTableQuery(event.target.value)} placeholder="Component/LRU, part number or function"/></label>
              <button type="button" className="fmeca-button" onClick={addItem}><Icons.plus/><span>Add item</span></button>
              <span className="fmeca-toolrow-note">Failure rates shown in {rateUnit === "lambda" ? "λ" : "FPMH"}{rateUnit === "lambda" ? ` (${rateDisplay.mode})` : ""} throughout this worksheet.</span>
            </div>
            <div className="fmeca-sheet-scroll">
              <table className="fmeca-sheet">
                <colgroup>
                  {FMECA_COLUMN_WIDTHS.map((width, index) => <col key={`fmeca-col-${index}`} style={{ width }}/>)}
                </colgroup>
                <thead className="fmeca-sheet-head">
                  <tr className="fmeca-header-groups">
                    {FMECA_HEADER_GROUPS.map(entry => entry.kind === "group" ? (
                      <th key={`fmeca-group-${entry.group}`} colSpan={entry.span} scope="colgroup" className={`fmeca-group-head fmeca-group-${entry.group}`}>
                        {FMECA_GROUP_LABELS[entry.group]}
                      </th>
                    ) : (
                      <ResizableHeader
                        key={`fmeca-heading-${entry.column.key}`}
                        index={entry.index}
                        width={FMECA_COLUMN_WIDTHS[entry.index]}
                        rowSpan={2}
                        onResize={resizeColumn}
                        className={fmecaHeaderClass(entry.column, entry.index)}
                        ariaLabel={columnHeaderLabel(entry.column)}
                      >
                        <ExcelColumnFilter
                          label={columnHeaderLabel(entry.column)}
                          display={headerDisplay(entry.column)}
                          values={[]}
                          value=""
                          onChange={value => setColumnFilters(current => ({ ...current, [entry.column.key]: value }))}
                          onSort={direction => setTableSort({ key: entry.column.key, direction })}
                          numeric={false}
                        />
                      </ResizableHeader>
                    ))}
                    <ResizableHeader
                      key="fmeca-heading-actions"
                      index={FMECA_COLUMNS.length}
                      width={FMECA_COLUMN_WIDTHS[FMECA_COLUMNS.length]}
                      rowSpan={2}
                      onResize={resizeColumn}
                      ariaLabel="Remove"
                    />
                  </tr>
                  <tr className="fmeca-header-sub">
                    {FMECA_COLUMNS.map((column, index) => column.group ? (
                      <ResizableHeader
                        key={`fmeca-subheading-${column.key}`}
                        index={index}
                        width={FMECA_COLUMN_WIDTHS[index]}
                        onResize={resizeColumn}
                        className={fmecaHeaderClass(column, index)}
                        ariaLabel={column.label}
                      >
                        <ExcelColumnFilter
                          label={column.label}
                          display={headerDisplay(column)}
                          values={[]}
                          value=""
                          onChange={value => setColumnFilters(current => ({ ...current, [column.key]: value }))}
                          onSort={direction => setTableSort({ key: column.key, direction })}
                          numeric={column.numeric}
                        />
                      </ResizableHeader>
                    ) : null)}
                  </tr>
                </thead>
                <tbody>
                  <tr><td colSpan={FMECA_TOTAL_COLUMNS} className="fmeca-table-empty">Loading analysis…</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
    </section>
  );
}
  const saveName = saveTarget?.split("/").pop() || "Untitled FMECA";
  const quantitative = record.mode === "fmeca";
  const columnByKey = new Map(FMECA_COLUMNS.map(column => [column.key, column]));
  const itemFilters = FMECA_COLUMNS.filter(column => column.scope === "item" && columnFilters[column.key]);
  const modeFilters = FMECA_COLUMNS.filter(column => column.scope === "mode" && columnFilters[column.key]);
  function itemMatchesFilters(item: FmecaItemRecord) {
    return itemFilters.every(column => excelFilterMatches(columnFilters[column.key] ?? "", column.itemValue?.(item) ?? ""));
  }
  function modeMatchesFilters(item: FmecaItemRecord, mode: FmecaModeResult) {
    return modeFilters.every(column => excelFilterMatches(columnFilters[column.key] ?? "", column.modeValue?.(item, mode, rateUnit, rateDisplay.mode) ?? ""));
  }
  /** Filters the modes of one item and, when a mode column is being sorted,
   *  orders the surviving modes by that column. */
  function visibleModes(result: FmecaItemResult) {
    const matched = result.modes.filter(mode => modeMatchesFilters(result.item, mode));
    const sortColumn = tableSort ? columnByKey.get(tableSort.key) : undefined;
    return sortColumn?.scope === "mode"
      ? sortRowsBy(matched, tableSort, (mode, key) => columnByKey.get(key)?.modeValue?.(result.item, mode, rateUnit, rateDisplay.mode) ?? "")
      : matched;
  }
  const visibleResults = analysis.items.filter(result => {
    const searchText = `${result.item.reference} ${result.item.item} ${result.item.function}`.toLowerCase();
    return searchText.includes(tableQuery.toLowerCase()) &&
      itemMatchesFilters(result.item) &&
      (!modeFilters.length || result.modes.some(mode => modeMatchesFilters(result.item, mode)));
  });
  const sortedResults = sortRowsBy(visibleResults, tableSort, (result, key) => {
    const column = columnByKey.get(key);
    if (!column) return "";
    if (column.scope === "item") return column.itemValue?.(result.item) ?? "";
    const mode = visibleModes(result)[0] ?? result.modes[0];
    return mode ? column.modeValue?.(result.item, mode, rateUnit, rateDisplay.mode) ?? "" : "";
  });
  function columnFilterValues(column: FmecaColumn) {
    if (column.scope === "item") return record.items.map(item => column.itemValue?.(item));
    return record.items.flatMap(item => item.modes.map(mode => column.modeValue?.(item, mode, rateUnit, rateDisplay.mode)));
  }
  function columnHeaderLabel(column: FmecaColumn): string {
    if (column.key === "componentRate") return rateUnit === "lambda" ? "Failure rate (λ)" : "Failure rate (FPMH)";
    if (column.key === "totalRate") return rateUnit === "lambda" ? "Total Failure Rate [λ × Qty]" : "Total Failure Rate [FPMH × Qty]";
    return column.label;
  }

  function headerDisplay(column: FmecaColumn) {
    if (column.key === "componentRate") {
      return (
        <span className="fmeca-col-title fmeca-col-title-rate">
          <span className="fmeca-col-name">Failure Rate</span>
          <span className="fmeca-col-formula">
            <span className="fmeca-rate-paren">(</span>
            <button
              type="button"
              className="fmeca-rate-unit-toggle"
              onClick={event => {
                event.stopPropagation();
                setRateUnit(current => current === "lambda" ? "fpmh" : "lambda");
              }}
              title="Click to switch between λ and FPMH"
              aria-label={`Switch failure rate unit (currently ${rateUnit === "lambda" ? "λ" : "FPMH"})`}
            >
              {rateUnit === "lambda" ? "λ" : "FPMH"}
            </button>
            <span className="fmeca-rate-paren">)</span>
          </span>
        </span>
      );
    }
    if (column.key === "totalRate") {
      return (
        <span className="fmeca-col-title fmeca-col-title-rate">
          <span className="fmeca-col-name">Total Failure Rate</span>
          <span className="fmeca-col-formula">[{rateUnit === "lambda" ? "λ" : "FPMH"} × Qty]</span>
        </span>
      );
    }
    return column.label;
  }
  function renderModeCell(key: string, item: FmecaItemRecord, mode: FmecaWorksheetMode) {
    const rates = fmecaModeRates(item.quantity ?? 1, mode);
    const riskLevel = mode.riskLevel ?? fmecaRiskFromMatrix(normalizeSeverity(mode.severity), normalizeFrequency(mode.probability), riskMatrix);
    const blank = isBlankFmecaMode(mode);
    switch (key) {
      case "failureId":
        return <input className="fmeca-row-number" value={mode.failureId ?? ""} placeholder="Enter ID" onChange={event => updateMode(item.id, mode.id, { failureId: event.target.value })} aria-label="FMECA ID"/>;
      case "component":
        return <input className="fmeca-item-name" value={item.item} onChange={event => updateItem(item.id, { item: event.target.value })} aria-label="Component/LRU"/>;
      case "partNumber":
        return <input className="fmeca-ref" value={item.reference} onChange={event => updateItem(item.id, { reference: event.target.value })} aria-label="Part Number"/>;
      case "function":
        return <input value={item.function ?? ""} onChange={event => updateItem(item.id, { function: event.target.value })} aria-label="Function"/>;
      case "failureMode":
        return <input value={mode.failureMode} onChange={event => updateMode(item.id, mode.id, { failureMode: event.target.value })} aria-label="Failure Mode"/>;
      case "cause":
        return <input value={mode.cause} onChange={event => updateMode(item.id, mode.id, { cause: event.target.value })} aria-label="Failure Cause"/>;
      case "localEffect":
        return <input value={mode.localEffect} onChange={event => updateMode(item.id, mode.id, { localEffect: event.target.value })} aria-label="Failure Effect — Local"/>;
      case "trainServiceEffect":
        return <input value={mode.nextEffect} onChange={event => updateMode(item.id, mode.id, { nextEffect: event.target.value })} aria-label="Failure Effect — Train - Service"/>;
      case "trainSafetyEffect":
        return <input value={mode.endEffect} onChange={event => updateMode(item.id, mode.id, { endEffect: event.target.value })} aria-label="Failure Effect — Train Safety"/>;
      case "componentRate":
        return (
          <RateInput
            value={displayRateValue(mode.lambdaP, rateUnit)}
            mode={fmecaRateMode(rateUnit, rateDisplay.mode)}
            onCommit={value => updateMode(item.id, mode.id, { lambdaP: rateUnit === "lambda" ? value * 1e6 : value })}
            ariaLabel={rateUnit === "lambda" ? "Failure rate (λ)" : "Failure rate (FPMH)"}
            min={0}
            empty={blank}
          />
        );
      case "totalRate":
        return blank ? formatRate(0, fmecaRateMode(rateUnit, rateDisplay.mode)) : formatRate(displayRateValue(rates.totalFailureRate, rateUnit), fmecaRateMode(rateUnit, rateDisplay.mode));
      case "mtbf":
        return blank ? "0.0" : formatMetric(rates.mtbf, 2);
      case "failureModePercent":
        return (
          <input
            type="number"
            min="0"
            max="1"
            step="0.01"
            value={blank ? "" : (mode.alpha > 0 ? mode.alpha : "")}
            onChange={event => updateMode(item.id, mode.id, { alpha: Math.min(1, Math.max(0, Number(event.target.value) || 0)) })}
            aria-label="Failure mode ratio"
          />
        );
      case "failureModeRate":
        return blank ? "" : formatRate(displayRateValue(rates.failureModeRate, rateUnit), fmecaRateMode(rateUnit, rateDisplay.mode));
      case "severity":
        return (
          <select className={blank ? undefined : `sev-select sev-${mode.severity}`} value={blank ? "" : mode.severity} onChange={event => updateMode(item.id, mode.id, { severity: event.target.value as FmecaSeverity })} aria-label="Safety Severity">
            {blank && <option value="">—</option>}
            {severities.map(severity => <option key={severity.value} value={severity.value}>{severity.short}</option>)}
          </select>
        );
      case "frequency":
        return (
          <select value={blank ? "" : mode.probability} onChange={event => updateMode(item.id, mode.id, { probability: event.target.value as FmecaFrequency })} aria-label="Frequency">
            {blank && <option value="">—</option>}
            {frequencies.map(frequency => <option key={frequency.value} value={frequency.value}>{frequency.short}</option>)}
          </select>
        );
      case "riskBeforeMitigation":
        return blank ? null : <span className={`fmeca-worst risk-${riskLevel}`}>{riskLabel(riskLevel)}</span>;
      case "serviceCategory":
        return <input value={mode.serviceCategory ?? ""} onChange={event => updateMode(item.id, mode.id, { serviceCategory: event.target.value })} aria-label="Reliability Classification"/>;
      case "failurePrevention":
        return <input value={mode.compensating} onChange={event => updateMode(item.id, mode.id, { compensating: event.target.value })} aria-label="Preventive or Mitigation measures"/>;
      case "detection":
        return <input value={mode.detection} onChange={event => updateMode(item.id, mode.id, { detection: event.target.value })} aria-label="Failure Detection Methods"/>;
      case "remarks":
        return <input value={mode.remarks ?? ""} onChange={event => updateMode(item.id, mode.id, { remarks: event.target.value })} aria-label="Remarks"/>;
      default:
        return null;
    }
  }
  const visibleColumnWidths = columnWidths;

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

        <label className="fmeca-inline-field">Failure-rate unit
          <select value={rateUnit} onChange={event => setRateUnit(event.target.value as FailureRateUnit)} aria-label="Failure-rate unit">
            <option value="lambda">λ (failures/hour)</option><option value="fpmh">FPMH (failures per million hours)</option>
          </select>
        </label>
        {rateUnit === "lambda" && <RateFormatToggle kind="lambda" mode={rateDisplay.mode} onToggle={rateDisplay.toggle} />}

        <button type="button" className="fmeca-button" onClick={syncRegister} disabled={registerLoading} title={registerSource}><Icons.link/><span>Sync register</span></button>

        <span className="fmeca-toolbar-spacer"/>

        {/* Risk Matrix button - opens dialog instead of showing table inline, prevents page refresh */}
        <button type="button" className="fmeca-button primary" onClick={() => setRiskMatrixOpen(true)} title="Open Risk Matrix"><Icons.matrix/><span>Risk Matrix</span></button>

        <button type="button" className="fmeca-button" onClick={() => void saveNow()} disabled={saving} aria-busy={saving} data-action-state={saving ? "loading" : notice.startsWith("Saved") ? "success" : undefined}><Icons.save/><span>{saving ? "Saving…" : notice.startsWith("Saved") ? "Saved" : "Save"}</span></button>
        <button type="button" className="fmeca-button primary" onClick={() => setSaveOpen(true)} title="Save a copy of this FMECA worksheet"><Icons.download/><span>Save as</span></button>
      </header>

      {notice && <div className="fmeca-statusbar notice-only"><button type="button" className="fmeca-notice" onClick={() => setNotice("")}>{notice}</button></div>}

      <div className="fmeca-layout">
        <div className="fmeca-main">
          <div className="fmeca-toolrow">
            <label className="module-table-filter"><span>Filter items</span><input value={tableQuery} onChange={event => setTableQuery(event.target.value)} placeholder="Component/LRU, part number or function"/></label>
            <button type="button" className="fmeca-button" onClick={addItem}><Icons.plus/><span>Add item</span></button>
            <span className="fmeca-toolrow-note">Failure rates shown in {rateUnit === "lambda" ? "λ" : "FPMH"}{rateUnit === "lambda" ? ` (${rateDisplay.mode})` : ""} throughout this worksheet.</span>
          </div>

          <div className="fmeca-sheet-scroll">
            <table className="fmeca-sheet">
              <colgroup>
                {visibleColumnWidths.map((width, index) => <col key={`fmeca-col-${index}`} style={{ width }}/>) }
              </colgroup>
              <thead className="fmeca-sheet-head">
                <tr className="fmeca-header-groups">
                  {FMECA_HEADER_GROUPS.map(entry => entry.kind === "group" ? (
                    <th
                      key={`fmeca-group-${entry.group}`}
                      colSpan={entry.span}
                      scope="colgroup"
                      className={`fmeca-group-head fmeca-group-${entry.group}`}
                    >
                      {FMECA_GROUP_LABELS[entry.group]}
                    </th>
                  ) : (
                    <ResizableHeader
                      key={`fmeca-heading-${entry.column.key}`}
                      index={entry.index}
                      width={visibleColumnWidths[entry.index]}
                      rowSpan={2}
                      onResize={resizeColumn}
                      className={fmecaHeaderClass(entry.column, entry.index)}
                      ariaLabel={columnHeaderLabel(entry.column)}
                    >
                      <ExcelColumnFilter
                        label={columnHeaderLabel(entry.column)}
                        display={headerDisplay(entry.column)}
                        values={columnFilterValues(entry.column)}
                        value={columnFilters[entry.column.key] ?? ""}
                        onChange={value => setColumnFilters(current => ({ ...current, [entry.column.key]: value }))}
                        onSort={direction => setTableSort({ key: entry.column.key, direction })}
                        numeric={entry.column.numeric}
                      />
                    </ResizableHeader>
                  ))}
                  <ResizableHeader
                    key="fmeca-heading-actions"
                    index={FMECA_COLUMNS.length}
                    width={visibleColumnWidths[FMECA_COLUMNS.length]}
                    rowSpan={2}
                    onResize={resizeColumn}
                    ariaLabel="Remove"
                  />
                </tr>
                <tr className="fmeca-header-sub">
                  {FMECA_COLUMNS.map((column, index) => column.group ? (
                    <ResizableHeader
                      key={`fmeca-subheading-${column.key}`}
                      index={index}
                      width={visibleColumnWidths[index]}
                      onResize={resizeColumn}
                      className={fmecaHeaderClass(column, index)}
                      ariaLabel={column.label}
                    >
                      <ExcelColumnFilter
                        label={column.label}
                        display={
                          <span className="fmeca-col-title">
                            <span className="fmeca-col-name">{column.heading ?? column.label}</span>
                          </span>
                        }
                        values={columnFilterValues(column)}
                        value={columnFilters[column.key] ?? ""}
                        onChange={value => setColumnFilters(current => ({ ...current, [column.key]: value }))}
                        onSort={direction => setTableSort({ key: column.key, direction })}
                        numeric={column.numeric}
                      />
                    </ResizableHeader>
                  ) : null)}
                </tr>
              </thead>
              <tbody>
                {sortedResults.map((result, index) => {
                  const modes = visibleModes(result);
                  return (
                    <Fragment key={`fmeca-item-${index}-${result.item.id}`}>
                      {modes.map(mode => {
                        const blank = isBlankFmecaMode(mode);
                        const lastMode = result.item.modes.length <= 1;
                        return (
                          <tr key={`fmeca-mode-${index}-${mode.id}`} className={`fmeca-mode-row ${blank ? "fmeca-blank-row" : `sev-${mode.severity}`}`}>
                            {FMECA_COLUMNS.map(column => (
                              <td
                                key={column.key}
                                className={[
                                  column.key === "failureId" ? "sticky-col fmeca-mode-cell" : "",
                                  column.tone ? `fmeca-tone-${column.tone}` : "",
                                  COMPUTED_COLUMN_KEYS.has(column.key) ? "fmeca-computed" : "",
                                  RISK_COLUMN_KEYS.has(column.key) ? "fmeca-cell-risk" : "",
                                ].filter(Boolean).join(" ") || undefined}
                              >
                                {renderModeCell(column.key, result.item, mode)}
                              </td>
                            ))}
                            <td className="fmeca-row-actions">
                              <button type="button" className="fmeca-row-add" onClick={() => addMode(result.item.id)} title="Add failure mode" aria-label="Add failure mode"><Icons.plus/></button>
                              <button type="button" className="fmeca-row-delete" onClick={() => lastMode ? removeItem(result.item.id) : removeMode(result.item.id, mode.id)} title={lastMode ? "Remove item" : "Remove failure mode"} aria-label={lastMode ? "Remove item" : `Remove ${mode.failureMode || "failure mode"}`}><Icons.trash/></button>
                            </td>
                          </tr>
                        );
                      })}
                      {!modes.length && (
                        <tr key={`fmeca-empty-${index}`} className="fmeca-empty-row"><td colSpan={FMECA_TOTAL_COLUMNS}>{result.modes.length ? "No failure modes match these filters." : "No failure modes. Add one to continue the analysis."}</td></tr>
                      )}
                    </Fragment>
                  );
                })}
                {!sortedResults.length && (
                  <tr><td colSpan={FMECA_TOTAL_COLUMNS} className="fmeca-table-empty">{record.items.length ? "No items match these filters." : "No items yet. Click Sync register or Add item to start."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {syncChoiceOpen && (
        <div className="app-dialog-backdrop reveal-mask" onPointerDown={event => { if (event.target === event.currentTarget) setSyncChoiceOpen(false); }}>
          <section
            className="app-dialog expand-anchor fmeca-sync-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fmeca-sync-dialog-title"
            aria-describedby="fmeca-sync-dialog-message"
          >
            <header>
              <span className="app-dialog-kicker">Sync register</span>
              <h2 id="fmeca-sync-dialog-title">Existing data found in FMECA table</h2>
              <p id="fmeca-sync-dialog-message">
                This worksheet already contains entered data. Choose how to sync {register.length} item{register.length === 1 ? "" : "s"} from the Data Register:
              </p>
            </header>
            <div className="fmeca-sync-options">
              <button type="button" className="fmeca-sync-option danger" onClick={applySyncReplace}>
                <strong>1. Remove current data and sync all</strong>
                <span>Clears the current worksheet rows and replaces them with all Data Register items (FMECA-001 to FMECA-{String(register.length).padStart(3, "0")}).</span>
              </button>
              <button type="button" className="fmeca-sync-option" onClick={applySyncAppend}>
                <strong>2. Add synced data after available data</strong>
                <span>Keeps your manually entered rows and appends the Data Register items below them ({formatFmecaId(nextSyncedFmecaStart(record.items))} to {formatFmecaId(nextSyncedFmecaStart(record.items) + register.length - 1)}).</span>
              </button>
            </div>
            <footer className="app-dialog-actions standalone">
              <button type="button" className="app-dialog-cancel" onClick={() => setSyncChoiceOpen(false)}>Cancel</button>
            </footer>
          </section>
        </div>
      )}

      {/* Risk Matrix dialog - opens as modal, prevents page refresh on selection */}
      {riskMatrixOpen && (
        <div className="app-dialog-backdrop reveal-mask" onPointerDown={event => { if (event.target === event.currentTarget) setRiskMatrixOpen(false); }}>
          <section
            className="app-dialog expand-anchor fmeca-risk-matrix-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fmeca-risk-matrix-dialog-title"
          >
            <header>
              <span className="app-dialog-kicker">Risk Matrix</span>
              <h2 id="fmeca-risk-matrix-dialog-title">EN 50126 Risk Assessment Matrix</h2>
            </header>
            <div className="fmeca-matrix-wrap">
              <table className="fmeca-matrix fmeca-matrix-legacy">
                <colgroup>
                  <col style={{ width: "30%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "10%" }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Safety Severity</th>
                    <th>Frequency</th>
                    <th>Risk Level</th>
                    <th>Description</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="sev-S1">
                    <td>S1 — Catastrophic</td>
                    <td>Frequent</td>
                    <td>Intolerable</td>
                    <td>Immediate elimination required</td>
                    <td>Eliminate hazard</td>
                  </tr>
                  <tr className="sev-S1">
                    <td>S1 — Catastrophic</td>
                    <td>Probable</td>
                    <td>Intolerable</td>
                    <td>Immediate elimination required</td>
                    <td>Eliminate hazard</td>
                  </tr>
                  <tr className="sev-S1">
                    <td>S1 — Catastrophic</td>
                    <td>Occasional</td>
                    <td>Intolerable</td>
                    <td>Immediate elimination required</td>
                    <td>Eliminate hazard</td>
                  </tr>
                  <tr className="sev-S1">
                    <td>S1 — Catastrophic</td>
                    <td>Remote</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S1">
                    <td>S1 — Catastrophic</td>
                    <td>Improbable</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S1">
                    <td>S1 — Catastrophic</td>
                    <td>Highly improbable</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S2">
                    <td>S2 — Critical</td>
                    <td>Frequent</td>
                    <td>Intolerable</td>
                    <td>Immediate elimination required</td>
                    <td>Eliminate hazard</td>
                  </tr>
                  <tr className="sev-S2">
                    <td>S2 — Critical</td>
                    <td>Probable</td>
                    <td>Intolerable</td>
                    <td>Immediate elimination required</td>
                    <td>Eliminate hazard</td>
                  </tr>
                  <tr className="sev-S2">
                    <td>S2 — Critical</td>
                    <td>Occasional</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S2">
                    <td>S2 — Critical</td>
                    <td>Remote</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S2">
                    <td>S2 — Critical</td>
                    <td>Improbable</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S2">
                    <td>S2 — Critical</td>
                    <td>Highly improbable</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S3">
                    <td>S3 — Severe</td>
                    <td>Frequent</td>
                    <td>Intolerable</td>
                    <td>Immediate elimination required</td>
                    <td>Eliminate hazard</td>
                  </tr>
                  <tr className="sev-S3">
                    <td>S3 — Severe</td>
                    <td>Probable</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S3">
                    <td>S3 — Severe</td>
                    <td>Occasional</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S3">
                    <td>S3 — Severe</td>
                    <td>Remote</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S3">
                    <td>S3 — Severe</td>
                    <td>Improbable</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S3">
                    <td>S3 — Severe</td>
                    <td>Highly improbable</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                  <tr className="sev-S4">
                    <td>S4 — Minor</td>
                    <td>Frequent</td>
                    <td>Undesirable</td>
                    <td>Reduce where practicable</td>
                    <td>Risk reduction</td>
                  </tr>
                  <tr className="sev-S4">
                    <td>S4 — Minor</td>
                    <td>Probable</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S4">
                    <td>S4 — Minor</td>
                    <td>Occasional</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S4">
                    <td>S4 — Minor</td>
                    <td>Remote</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S4">
                    <td>S4 — Minor</td>
                    <td>Improbable</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                  <tr className="sev-S4">
                    <td>S4 — Minor</td>
                    <td>Highly improbable</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                  <tr className="sev-S5">
                    <td>S5 — Negligible</td>
                    <td>Frequent</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S5">
                    <td>S5 — Negligible</td>
                    <td>Probable</td>
                    <td>Tolerable</td>
                    <td>Monitor and review</td>
                    <td>ALARP</td>
                  </tr>
                  <tr className="sev-S5">
                    <td>S5 — Negligible</td>
                    <td>Occasional</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                  <tr className="sev-S5">
                    <td>S5 — Negligible</td>
                    <td>Remote</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                  <tr className="sev-S5">
                    <td>S5 — Negligible</td>
                    <td>Improbable</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                  <tr className="sev-S5">
                    <td>S5 — Negligible</td>
                    <td>Highly improbable</td>
                    <td>Negligible</td>
                    <td>No further action</td>
                    <td>Routine monitoring</td>
                  </tr>
                </tbody>
              </table>
              <table className="fmeca-matrix fmeca-matrix-standard">
                <caption>Risk level by safety severity and frequency</caption>
                <thead>
                  <tr>
                    <th scope="col">Frequency ↓ / Safety severity →</th>
                    {EN50126_SEVERITIES.map(severity => <th key={severity.value} scope="col" title={severity.description}>{severity.short}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {EN50126_FREQUENCIES.map(frequency => <tr key={frequency.value}>
                    <th scope="row" title={frequency.description}>{frequency.short}</th>
                    {EN50126_SEVERITIES.map(severity => {
                      const risk = EN50126_RISK_MATRIX[severity.value][frequency.value];
                      return <td key={frequency.value} className={`risk-${risk}`} title={`${severity.label} / ${frequency.label}: ${risk}`}>
                        {risk.charAt(0).toUpperCase() + risk.slice(1)}
                      </td>;
                    })}
                  </tr>)}
                </tbody>
              </table>
            </div>
            <footer className="app-dialog-actions standalone">
              <button type="button" className="app-dialog-cancel" onClick={() => setRiskMatrixOpen(false)}>Close</button>
            </footer>
          </section>
        </div>
      )}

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
