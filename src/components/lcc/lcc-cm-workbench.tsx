"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  cmAssetFromRegisterClient,
  emptyCmAssetClient,
  type LccBootstrap,
  type LccCmAsset,
  type LccCmDocument,
  type LccCmProfile,
  type LccCmWorksheet,
  type LccInputs,
  type LccPeriodKey,
  type LccResult,
} from "@/lib/analysis-types";
import { isLccCmDocument, loadProjectRegister, readLccCm, saveLccCm, type Asset } from "@/data/workspace";
import { loadDocument, queueDocumentSave, saveDocument } from "@/services/documents/client";
import { readSaveLocations } from "@/services/documents/save-locations";
import { postCalculation } from "@/services/calculations/client";
import { loadAnalysisBootstrap } from "@/services/calculations/bootstrap";
import { Icons } from "@/lib/icons";
import { ModuleKpis } from "@/components/layout/header-kpis";
import SaveDialog from "@/components/documents/SaveDialog";
import type { ExportRow } from "@/components/reporting/ExportDialog";
import { notifyError } from "@/lib/notify";
import { ExcelColumnFilter, excelFilterMatches, sortRowsBy, type ExcelSortState } from "@/components/ui/excel-column-filter";
import { RateInput } from "@/components/ui/rate-format-toggle";
import { formatRate } from "@/lib/rate-format";
import { CURRENCY_OPTIONS } from "@/lib/currencies";

const PERIOD_OPTIONS: { key: LccPeriodKey; label: string }[] = [
  { key: "day", label: "1 day" },
  { key: "month", label: "1 month" },
  { key: "months6", label: "6 months" },
  { key: "year", label: "1 year" },
  { key: "years5", label: "5 years" },
  { key: "years10", label: "10 years" },
  { key: "years20", label: "20 years" },
  { key: "years35", label: "35 years" },
  { key: "custom", label: "Custom" },
];

const FALLBACK_LCC_INPUTS: LccInputs = {
  currency: "INR",
  discountRate: 1,
  operatingHoursPerYear: 1,
  horizonYears: 1,
  customHorizonYears: 1,
  includeAcquisition: true,
  includeDisposal: true,
  overheadRate: 0,
  residualRiskPerYear: 0,
  defaultDowntimeCostPerHour: 0,
};

function defaultDocument(inputs: LccInputs): LccCmDocument {
  return { formulaVersion: "lcc-cm-iec60300-3-3-v1", inputs: { ...inputs }, assets: [] };
}

function numberValue(value: string, minimum = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, parsed) : minimum;
}

const DEFAULT_CM_WORKSHEET: LccCmWorksheet = {
  failureMode: "",
  dutyCyclePercent: 100,
  maintenanceLevel: "",
  maintenanceTask: "",
  standardTool: "",
  specialTool: "",
  maintainer: "",
  note: "",
};

export default function LccCmWorkbench({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void }) {
  const [bootstrap, setBootstrap] = useState<LccBootstrap | null>(null);
  const defaults = bootstrap?.defaults ?? null;
  const [record, setRecord] = useState<LccCmDocument>(() => defaultDocument(FALLBACK_LCC_INPUTS));
  const [register, setRegister] = useState<Asset[]>([]);
  const [registerLoading, setRegisterLoading] = useState(true);
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [tableSort, setTableSort] = useState<ExcelSortState>(null);
  const hydratedPath = useRef<string | null>(null);
  const autoSeeded = useRef(false);
  const [periodKey, setPeriodKey] = useState<LccPeriodKey>("year");

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    void (async () => {
      let metadata: LccBootstrap | null = null;
      try {
        metadata = await loadAnalysisBootstrap<LccBootstrap>("lcc-cm");
        if (!active) return;
        setBootstrap(metadata);
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : "Could not load LCC-CM metadata.");
      }
      const inputs = metadata?.defaults.inputs ?? FALLBACK_LCC_INPUTS;
      const apply = (next: LccCmDocument) => {
        setRecord({ ...next, inputs: { ...inputs, ...next.inputs } });
      };

      if (!documentPath) {
        const saved = await readLccCm();
        if (!active) return;
        apply(saved ?? defaultDocument(inputs));
        hydratedPath.current = "";
        setHydrated(true);
        // Resume from the last location used by this module.
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations.lcccm;
        if (typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isLccCmDocument(remote)) return;
        apply(remote);
        hydratedPath.current = remembered;
        setSaveTarget(remembered);
      } else {
        hydratedPath.current = null;
        const remote = await loadDocument(documentPath);
        if (!active) return;
        if (isLccCmDocument(remote)) apply(remote);
        hydratedPath.current = documentPath;
        setHydrated(true);
      }
    })();

    return () => { active = false; };
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setRegisterLoading(true);
    void loadProjectRegister(documentPath).then(result => {
      if (!active) return;
      setRegister(result.assets);
      setRegisterLoading(false);
    }).catch(() => {
      if (active) { setRegister([]); setRegisterLoading(false); }
    });
    return () => { active = false; };
  }, [documentPath]);

  const [analysis, setAnalysis] = useState<LccResult | null>(null);
  useEffect(() => {
    if (!hydrated) return;
      const controller = new AbortController();
      const timer = window.setTimeout(() => {
        void postCalculation<LccResult>("/api/calculate/lcc-cm", { document: record, selectedKey: periodKey }, controller.signal)
        .then(result => { if (!controller.signal.aborted) setAnalysis(result); })
        .catch(() => { if (!controller.signal.aborted) setNotice("Unable to calculate LCC-CM analysis."); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [record, periodKey, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const next = snapshot();
    void saveLccCm(next, saveTarget ?? undefined);
    if (saveTarget && hydratedPath.current === saveTarget) queueDocumentSave(saveTarget, next);
  }, [record, hydrated, saveTarget]);

  // A brand-new, unsaved document starts from the project Data Register.
  useEffect(() => {
    if (!hydrated || autoSeeded.current || !defaults) return;
    if (hydratedPath.current !== "" || record.assets.length || !register.length) return;
    autoSeeded.current = true;
    setRecord(current => ({ ...current, assets: register.map(asset => cmAssetFromRegisterClient(asset, defaults, current.inputs)) }));
    setNotice(`Imported ${register.length} asset${register.length === 1 ? "" : "s"} from the Data Register.`);
  }, [hydrated, register, record.assets.length, defaults]);

  useEffect(() => {
    if (!analysis) return;
    const rows: ExportRow[] = analysis.assets.map(result => {
      const asset = record.assets.find(candidate => candidate.id === result.id);
      return {
        tag: result.tag,
        description: result.description,
        cm: asset
          ? `${asset.cm.crewSize} crew — ${asset.cm.labourRate}/h — parts ${asset.cm.partsCostPerRepair} — delay ${asset.cm.logisticDelayHours}h`
          : "—",
        acquisition: result.acquisition.toFixed(2),
        npv: result.selectedNpv.toFixed(2),
      };
    });
    onReportChange?.(rows);
  }, [analysis, record.assets, onReportChange]);

  function snapshot(): LccCmDocument {
    return { ...record, inputs: { ...(defaults?.inputs ?? FALLBACK_LCC_INPUTS), ...record.inputs } };
  }

  function updateOptions(patch: Partial<LccInputs>) {
    setRecord(current => ({ ...current, inputs: { ...current.inputs, ...patch } }));
  }

  function updateAsset(id: string, patch: Partial<LccCmAsset>) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === id ? { ...asset, ...patch } : asset),
    }));
  }

  function updateProfile(id: string, patch: Partial<LccCmProfile>) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === id ? { ...asset, cm: { ...asset.cm, ...patch } } : asset),
    }));
  }

  function updateWorksheet(id: string, patch: Partial<LccCmWorksheet>) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === id ? { ...asset, worksheet: { ...DEFAULT_CM_WORKSHEET, ...asset.worksheet, ...patch } } : asset),
    }));
  }

  function addAsset() {
    if (!defaults) return;
    setRecord(current => {
      const asset = emptyCmAssetClient(defaults, current.inputs);
      return { ...current, assets: [...current.assets, { ...asset, tag: `ASSET-${current.assets.length + 1}` }] };
    });
  }

  function removeAsset(id: string) {
    setRecord(current => ({ ...current, assets: current.assets.filter(asset => asset.id !== id) }));
  }

  function importRegister() {
    if (!defaults) { notifyError("LCC metadata is still loading.", "Try again in a moment."); return; }
    if (registerLoading) { notifyError("The Data Register is still loading.", "Try again in a moment."); return; }
    if (!register.length) { notifyError("The Data Register is empty.", "Add components there first."); return; }
    setRecord(current => {
      const linked = new Map(current.assets.filter(asset => asset.assetId).map(asset => [asset.assetId as string, asset]));
      const manual = current.assets.filter(asset => !asset.assetId);
      const fromRegister = register.map(asset => {
        const existing = linked.get(asset.id);
        if (existing) {
          return {
            ...existing,
            tag: asset.tag,
            description: asset.description,
            system: asset.system,
            qty: Math.max(1, Math.round(asset.qty || 1)),
            lambda: asset.lambda,
            mttr: asset.mttr,
            criticality: asset.criticality,
          };
        }
        return cmAssetFromRegisterClient(asset, defaults, current.inputs);
      });
      return { ...current, assets: [...fromRegister, ...manual] };
    });
    setNotice(`Imported ${register.length} asset${register.length === 1 ? "" : "s"} from the Data Register.`);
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

  function cmColumnValue(asset: LccCmAsset, key: string): string {
    const worksheet = asset.worksheet;
    switch (key) {
      case "tag": return asset.tag;
      case "description": return asset.description;
      case "qty": return String(asset.qty);
      case "mode": return worksheet?.failureMode ?? "";
      case "lambda": return formatRate(asset.lambda * 1_000_000, "number");
      case "mtbf": return asset.lambda > 0 ? formatValue(1 / asset.lambda, 0) : "—";
      case "duty": return String(worksheet?.dutyCyclePercent ?? 100);
      case "level": return worksheet?.maintenanceLevel ?? "";
      case "task": return worksheet?.maintenanceTask ?? "";
      case "stdTool": return worksheet?.standardTool ?? "";
      case "specTool": return worksheet?.specialTool ?? "";
      case "maintainer": return worksheet?.maintainer ?? "";
      case "diagnosis": return String(asset.cm.adminDelayHours);
      case "logistics": return String(asset.cm.logisticDelayHours);
      case "personnel": return String(asset.cm.crewSize);
      case "repair": return String(asset.mttr * 60);
      case "labourRate": return String(asset.cm.labourRate);
      case "downtime": return String(asset.cm.downtimeCostPerHour);
      case "callout": return String(asset.cm.calloutCost);
      case "material": return String(asset.cm.partsCostPerRepair);
      case "labourRepair": return formatCurrency(asset.cm.crewSize * asset.cm.labourRate * asset.mttr);
      case "note": return worksheet?.note ?? "";
      default: return "";
    }
  }

  const visibleAssets = sortRowsBy(
    record.assets.filter((asset) =>
      Object.entries(columnFilters).every(([key, filter]) => excelFilterMatches(filter, cmColumnValue(asset, key))),
    ),
    tableSort,
    cmColumnValue,
  );

  function cmHeader(key: string, label: string, numeric = false) {
    return (
      <th key={key}>
        <ExcelColumnFilter
          label={label}
          values={record.assets.map(asset => cmColumnValue(asset, key))}
          value={columnFilters[key] ?? ""}
          numeric={numeric}
          onChange={value => setColumnFilters(current => ({ ...current, [key]: value }))}
          onSort={direction => setTableSort({ key, direction })}
        />
      </th>
    );
  }
  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  const saveName = saveTarget?.split("/").pop() || "Untitled LCC-CM";

  function formatValue(value: number, digits = 2) {
    if (!Number.isFinite(value)) return "—";
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e6 || magnitude < 1e-3) return value.toExponential(3);
    return value.toLocaleString("en-US", { maximumFractionDigits: digits });
  }

  function formatCurrency(value: number) {
    if (!Number.isFinite(value)) return "—";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: record.inputs.currency || "INR",
      maximumFractionDigits: Math.abs(value) >= 1e6 ? 0 : 2,
    }).format(value);
  }

  if (!analysis) return <section className="lcc-workbench"><div className="workspace-empty">Calculating analysis…</div></section>;

  return (
    <section className="lcc-cm-workbench">
      {analysis.ok && <ModuleKpis
        ariaLabel="Corrective maintenance life cycle cost headline results"
        metrics={[
          { symbol: "NPV", name: "Total life cycle cost", value: formatCurrency(analysis.selected.npv), primary: true },
          { symbol: "ΣC", name: "Undiscounted total", value: formatCurrency(analysis.selected.undiscounted), primary: true },
          { symbol: "EAC", name: "Equivalent annual cost", value: formatCurrency(analysis.selected.eac), unit: "/yr" },
          { symbol: `${record.inputs.currency}/h`, name: "Cost per operating hour", value: formatCurrency(analysis.selected.costPerOperatingHour) },
        ]}
      />}
      <header className="lcc-cm-toolbar">
         <label className="lcc-cm-inline-field">Discount %
           <input type="number" min="1" max="100" step="0.1" value={String(record.inputs.discountRate)} onChange={event => updateOptions({ discountRate: Math.min(100, numberValue(event.target.value, 1)) })} />
        </label>

        <label className="lcc-cm-inline-field">Horizon
          <select value={periodKey} onChange={event => setPeriodKey(event.target.value as LccPeriodKey)}>
            {PERIOD_OPTIONS.map(period => <option key={period.key} value={period.key}>{period.label}</option>)}
          </select>
        </label>

        {periodKey === "custom" && (
          <label className="lcc-cm-inline-field">Custom years
            <input type="number" min="0.1" step="0.1" value={String(record.inputs.customHorizonYears)} onChange={event => updateOptions({ customHorizonYears: numberValue(event.target.value, 0.1) })}/>
          </label>
        )}

        <label className="lcc-cm-inline-field">Hours/yr
          <input type="number" min="0" step="1" value={String(record.inputs.operatingHoursPerYear)} onChange={event => updateOptions({ operatingHoursPerYear: numberValue(event.target.value) })} placeholder="e.g. 8760"/>
        </label>

        <label className="lcc-cm-inline-field">Overhead %
          <input type="number" min="0" step="1" value={String(record.inputs.overheadRate)} onChange={event => updateOptions({ overheadRate: numberValue(event.target.value) })}/>
        </label>

        <label className="lcc-cm-inline-field">Residual risk
          <input type="number" min="0" step="100" value={String(record.inputs.residualRiskPerYear)} onChange={event => updateOptions({ residualRiskPerYear: numberValue(event.target.value) })} placeholder="e.g. 0"/>
        </label>

        <span className="lcc-cm-toolbar-spacer"/>

        <label className="lcc-cm-inline-field lcc-currency-field">Currency
          <select value={record.inputs.currency || "INR"} onChange={event => updateOptions({ currency: event.target.value })}>
            {CURRENCY_OPTIONS.map(([code, label]) => <option key={code} value={code}>{code} — {label}</option>)}
          </select>
        </label>

        <button type="button" className="lcc-cm-button" onClick={addAsset} disabled={saving}>
          <Icons.plus/><span>Add Asset</span>
        </button>
        <button type="button" className="lcc-cm-button" onClick={() => void saveNow()} disabled={saving} aria-busy={saving} data-action-state={saving ? "loading" : notice.startsWith("Saved") ? "success" : undefined}>
          <Icons.save/><span>{saving ? "Saving…" : "Save"}</span>
        </button>
        <button type="button" className="lcc-cm-button primary" onClick={() => setSaveOpen(true)}>
          <Icons.download/><span>Save as</span>
        </button>
      </header>

      {notice && <div className="lcc-cm-statusbar notice-only"><button type="button" className="lcc-cm-notice" onClick={() => setNotice("")}>{notice}</button></div>}

      <div className="lcc-cm-layout">
        <aside className="lcc-cm-input-panel">
          <div className="lcc-cm-panel-head">
            <div><strong>Corrective-maintenance register</strong><span>One Excel-style line per part; Quantity is entered once and drives all calculations.</span></div>
             <button type="button" className="lcc-cm-button small" onClick={importRegister} disabled={registerLoading}>
              <Icons.table/><span>{registerLoading ? "Loading…" : "Import"}</span>
            </button>
          </div>

          <div className="lcc-cm-table-scroll">
            <table className="lcc-cm-data-table">
              <colgroup>
                <col style={{ width: 92 }} />
                <col style={{ width: 190 }} />
                <col style={{ width: 86 }} />
                <col style={{ width: 150 }} />
                <col style={{ width: 132 }} />
                <col style={{ width: 88 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 112 }} />
                <col style={{ width: 160 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 110 }} />
                <col style={{ width: 108 }} />
                <col style={{ width: 108 }} />
                <col style={{ width: 106 }} />
                <col style={{ width: 124 }} />
                <col style={{ width: 104 }} />
                <col style={{ width: 112 }} />
                <col style={{ width: 98 }} />
                <col style={{ width: 118 }} />
                <col style={{ width: 126 }} />
                <col style={{ width: 200 }} />
                <col style={{ width: 34 }} />
              </colgroup>
              <thead className="lcc-sheet-head">
                <tr className="lcc-header-groups">
                  <th colSpan={3} className="lcc-group-head lcc-group-asset">Asset / Component</th>
                  <th colSpan={4} className="lcc-group-head lcc-group-reliability">Failure &amp; Reliability</th>
                  <th colSpan={9} className="lcc-group-head lcc-group-maintenance">Maintenance Planning</th>
                  <th colSpan={6} className="lcc-group-head lcc-group-cost">Cost Model</th>
                  <th rowSpan={2} data-no-resize></th>
                </tr>
                <tr className="lcc-header-sub">
                  {cmHeader("tag", "P/N")}
                  {cmHeader("description", "Description")}
                  {cmHeader("qty", "Quantity", true)}
                  {cmHeader("mode", "Failure mode")}
                  {cmHeader("lambda", "Failure rate (FPMH)", true)}
                  {cmHeader("mtbf", "MTBF (h)", true)}
                  {cmHeader("duty", "Duty cycle (%)", true)}
                  {cmHeader("level", "Maintenance level")}
                  {cmHeader("task", "Maintenance task")}
                  {cmHeader("stdTool", "Standard tool")}
                  {cmHeader("specTool", "Special tool")}
                  {cmHeader("maintainer", "Maintainer")}
                   {cmHeader("diagnosis", "Diagnosis (h)", true)}
                   {cmHeader("logistics", "Logistics / access (h)", true)}
                  {cmHeader("personnel", "Personnel", true)}
                   {cmHeader("repair", "Repair activity (h)", true)}
                   {cmHeader("labourRate", `Labour rate / h (${record.inputs.currency})`, true)}
                   {cmHeader("downtime", `Downtime cost / h (${record.inputs.currency})`, true)}
                   {cmHeader("callout", `Callout cost (${record.inputs.currency})`, true)}
                   {cmHeader("material", `Material / repair (${record.inputs.currency})`, true)}
                   {cmHeader("labourRepair", `Labour / repair (${record.inputs.currency})`, true)}
                  {cmHeader("note", "Remarks")}
                </tr>
              </thead>
              <tbody>
                {visibleAssets.map(asset => (
                  <Fragment key={asset.id}>
                    <tr>
                      <td>{asset.tag}</td>
                      <td><input type="text" value={asset.description} onChange={event => updateAsset(asset.id, { description: event.target.value })} aria-label={`Description for ${asset.tag}`}/></td>
                      <td><input type="number" min="1" step="1" value={String(asset.qty)} onChange={event => updateAsset(asset.id, { qty: numberValue(event.target.value, 1) })} aria-label={`Quantity for ${asset.tag}`}/></td>
                      <td><input value={asset.worksheet?.failureMode ?? ""} onChange={event => updateWorksheet(asset.id, { failureMode: event.target.value })} aria-label={`Failure mode for ${asset.tag}`}/></td>
                      <td><RateInput value={asset.lambda * 1_000_000} mode="number" onCommit={lambda => updateAsset(asset.id, { lambda: lambda / 1_000_000 })} ariaLabel={`Failure rate in FPMH for ${asset.tag}`}/></td>
                      <td>{asset.lambda > 0 ? formatValue(1 / asset.lambda, 0) : "—"}</td>
                      <td><input type="number" min="0" max="100" step="1" value={String(asset.worksheet?.dutyCyclePercent ?? 100)} onChange={event => updateWorksheet(asset.id, { dutyCyclePercent: numberValue(event.target.value) })} aria-label={`Duty cycle for ${asset.tag}`}/></td>
                      <td><input value={asset.worksheet?.maintenanceLevel ?? ""} onChange={event => updateWorksheet(asset.id, { maintenanceLevel: event.target.value })} aria-label={`Maintenance level for ${asset.tag}`}/></td>
                      <td><input value={asset.worksheet?.maintenanceTask ?? ""} onChange={event => updateWorksheet(asset.id, { maintenanceTask: event.target.value })} aria-label={`Maintenance task for ${asset.tag}`}/></td>
                      <td><input value={asset.worksheet?.standardTool ?? ""} onChange={event => updateWorksheet(asset.id, { standardTool: event.target.value })} aria-label={`Standard tool for ${asset.tag}`}/></td>
                      <td><input value={asset.worksheet?.specialTool ?? ""} onChange={event => updateWorksheet(asset.id, { specialTool: event.target.value })} aria-label={`Special tool for ${asset.tag}`}/></td>
                      <td><input value={asset.worksheet?.maintainer ?? ""} onChange={event => updateWorksheet(asset.id, { maintainer: event.target.value })} aria-label={`Maintainer for ${asset.tag}`}/></td>
                       <td><input type="number" min="0" step="0.1" value={String(asset.cm.adminDelayHours)} onChange={event => updateProfile(asset.id, { adminDelayHours: numberValue(event.target.value) })} aria-label={`Diagnosis duration in hours for ${asset.tag}`}/></td>
                       <td><input type="number" min="0" step="0.1" value={String(asset.cm.logisticDelayHours)} onChange={event => updateProfile(asset.id, { logisticDelayHours: numberValue(event.target.value) })} aria-label={`Logistics and access duration in hours for ${asset.tag}`}/></td>
                      <td><input type="number" min="1" step="1" value={String(asset.cm.crewSize)} onChange={event => updateProfile(asset.id, { crewSize: numberValue(event.target.value, 1) })} aria-label={`Personnel for ${asset.tag}`}/></td>
                       <td><input type="number" min="0" step="0.1" value={String(asset.mttr)} onChange={event => updateAsset(asset.id, { mttr: numberValue(event.target.value) })} aria-label={`Repair duration in hours for ${asset.tag}`}/></td>
                      <td><input type="number" min="0" step="1" value={String(asset.cm.labourRate)} onChange={event => updateProfile(asset.id, { labourRate: numberValue(event.target.value) })} aria-label={`Labour rate for ${asset.tag}`}/></td>
                      <td><input type="number" min="0" step="1" value={String(asset.cm.downtimeCostPerHour)} onChange={event => updateProfile(asset.id, { downtimeCostPerHour: numberValue(event.target.value) })} aria-label={`Downtime cost for ${asset.tag}`}/></td>
                      <td><input type="number" min="0" step="1" value={String(asset.cm.calloutCost)} onChange={event => updateProfile(asset.id, { calloutCost: numberValue(event.target.value) })} aria-label={`Callout cost for ${asset.tag}`}/></td>
                      <td><input type="number" min="0" step="1" value={String(asset.cm.partsCostPerRepair)} onChange={event => updateProfile(asset.id, { partsCostPerRepair: numberValue(event.target.value) })} aria-label={`Material cost for ${asset.tag}`}/></td>
                      <td>{formatCurrency(asset.cm.crewSize * asset.cm.labourRate * asset.mttr)}</td>
                      <td><input value={asset.worksheet?.note ?? ""} onChange={event => updateWorksheet(asset.id, { note: event.target.value })} aria-label={`Note for ${asset.tag}`}/></td>
                      <td><button type="button" className="lcc-cm-row-delete" onClick={() => removeAsset(asset.id)} aria-label={`Remove ${asset.tag}`}><Icons.trash/></button></td>
                    </tr>
                  </Fragment>
                ))}
                {!visibleAssets.length && <tr><td colSpan={23} className="lcc-cm-table-empty">{record.assets.length ? "No parts match these filters." : "No parts yet. Import the Data Register or add a row manually."}</td></tr>}
              </tbody>
            </table>
          </div>

          <button type="button" className="lcc-cm-add-row" onClick={addAsset}><Icons.plus/><span> Add asset</span></button>
        </aside>

        <div className="lcc-cm-main">
          <section className="lcc-cm-results-panel lcc-summary">
            {analysis.ok ? (
              <>
                <div className="lcc-cm-period-table">
                  <h3>LCC by selectable period</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Period</th>
                        <th>Years</th>
                        <th>Cost</th>
                        <th>NPV</th>
                        <th>EAC</th>
                        <th>{record.inputs.currency}/h</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.periods.map(period => (
                        <tr key={period.key}>
                          <td>{period.label}</td>
                          <td>{period.years.toFixed(2)}</td>
                          <td>{formatCurrency(period.undiscounted)}</td>
                          <td>{formatCurrency(period.npv)}</td>
                          <td>{formatCurrency(period.eac)}</td>
                          <td>{formatCurrency(period.costPerOperatingHour)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lcc-cm-categories">
                  <h3>Cost breakdown (NPV)</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>NPV ({record.inputs.currency})</th>
                        <th>Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.categories.map(category => (
                        <tr key={category.key}>
                          <td>{category.label}</td>
                          <td>{formatCurrency(category.amount)}</td>
                          <td>{(category.share * 100).toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lcc-cm-stages">
                  <h3>Life-cycle stages</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Stage</th>
                        <th>NPV ({record.inputs.currency})</th>
                        <th>Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.stages.map(stage => (
                        <tr key={stage.key}>
                          <td>{stage.label}</td>
                          <td>{formatCurrency(stage.amount)}</td>
                          <td>{(stage.share * 100).toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {analysis.sensitivity.length > 0 && (
                  <div className="lcc-cm-sensitivity">
                    <h3>Sensitivity analysis</h3>
                    <table>
                      <thead>
                        <tr>
                          <th>Factor</th>
                          <th>NPV ({record.inputs.currency})</th>
                          <th><span className="sr-only">Actions</span></th>
                          <th>× %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.sensitivity.map(row => (
                          <tr key={row.key}>
                            <td>{row.label}</td>
                            <td>{formatCurrency(row.npv)}</td>
                            <td>{formatCurrency(row.delta)}</td>
                            <td>{(row.deltaPct * 100).toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {analysis.warnings.length > 0 && (
                  <div className="lcc-cm-warnings" role="status">
                    <strong>Model checks</strong>
                    <ul>{analysis.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                )}
              </>
            ) : (
              <div className="lcc-cm-empty">
                <strong>No LCC result</strong>
                <p>Import the Data Register or add an asset to start the corrective-maintenance life-cycle cost.</p>
              </div>
            )}
          </section>
        </div>
      </div>

      <SaveDialog
        open={saveOpen}
        kind="lcccm"
        defaultFolder={saveFolder}
        defaultName={saveName}
        data={snapshot()}
        onClose={() => setSaveOpen(false)}
        onSaved={handleSaved}
      />
    </section>
  );
}

