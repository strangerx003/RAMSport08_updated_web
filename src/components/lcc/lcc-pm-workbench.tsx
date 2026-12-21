"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  emptyPmAssetClient,
  makePmTask,
  pmAssetFromRegisterClient,
  type LccBootstrap,
  type LccInputs,
  type LccPeriodKey,
  type LccPmAsset,
  type LccPmDocument,
  type LccPmTask,
  type LccPmWorksheet,
  type LccResult,
} from "@/lib/analysis-types";
import { isLccPmDocument, loadProjectRegister, readLccPm, saveLccPm, type Asset } from "@/data/workspace";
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
  currency: "USD",
  discountRate: 0,
  escalationRate: 0,
  operatingHoursPerYear: 1,
  horizonYears: 1,
  customHorizonYears: 1,
  includeAcquisition: true,
  includeDisposal: true,
  overheadRate: 0,
  residualRiskPerYear: 0,
  defaultDowntimeCostPerHour: 0,
};

function defaultDocument(inputs: LccInputs): LccPmDocument {
  return { formulaVersion: "lcc-pm-iec60300-3-3-v1", inputs: { ...inputs }, assets: [] };
}

function numberValue(value: string, minimum = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, parsed) : minimum;
}

const DEFAULT_PM_WORKSHEET: LccPmWorksheet = {
  stepNumber: "",
  maintenanceLevel: "",
  standardTool: "",
  specialTool: "",
  maintainer: "",
  note: "",
};

function pmTaskSortValue(task: LccPmTask, key: string): string | number {
  switch (key) {
    case "name": return task.name;
    case "frequency": return task.frequencyPerYear;
    case "labourHours": return task.labourHours;
    case "labourRate": return task.labourRate;
    case "material": return task.materialCost;
    case "downtimeHours": return task.downtimeHours;
    case "downtimeRate": return task.downtimeCostPerHour;
    case "support": return task.supportCost;
    case "active": return task.active ? "Yes" : "No";
    default: return "";
  }
}

export default function LccPmWorkbench({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void }) {
  const [bootstrap, setBootstrap] = useState<LccBootstrap | null>(null);
  const defaults = bootstrap?.defaults ?? null;
  const [record, setRecord] = useState<LccPmDocument>(() => defaultDocument(FALLBACK_LCC_INPUTS));
  const [register, setRegister] = useState<Asset[]>([]);
  const [registerLoading, setRegisterLoading] = useState(true);
  const [saveTarget, setSaveTarget] = useState<string | null>(documentPath ?? null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState("");
  const [tableQuery, setTableQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [descriptionFilter, setDescriptionFilter] = useState("");
  const [systemFilter, setSystemFilter] = useState("");
  const [quantityFilter, setQuantityFilter] = useState("");
  const [lambdaFilter, setLambdaFilter] = useState("");
  const [mttrFilter, setMttrFilter] = useState("");
  const [tasksFilter, setTasksFilter] = useState("");
  const [tableSort, setTableSort] = useState<ExcelSortState>(null);
  const [taskFilters, setTaskFilters] = useState<Record<string, string>>({});
  const [taskSorts, setTaskSorts] = useState<Record<string, ExcelSortState>>({});
  const hydratedPath = useRef<string | null>(null);
  const autoSeeded = useRef(false);
  const [periodKey, setPeriodKey] = useState<LccPeriodKey>("year");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    void (async () => {
      let metadata: LccBootstrap | null = null;
      try {
        metadata = await loadAnalysisBootstrap<LccBootstrap>("lcc-pm");
        if (!active) return;
        setBootstrap(metadata);
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : "Could not load LCC-PM metadata.");
      }
      const inputs = metadata?.defaults.inputs ?? FALLBACK_LCC_INPUTS;
      const apply = (next: LccPmDocument) => {
        setRecord({ ...next, inputs: { ...inputs, ...next.inputs } });
      };

      if (!documentPath) {
        const saved = await readLccPm();
        if (!active) return;
        apply(saved ?? defaultDocument(inputs));
        hydratedPath.current = "";
        setHydrated(true);
        // Resume from the last location used by this module.
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations.lccpm;
        if (typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isLccPmDocument(remote)) return;
        apply(remote);
        hydratedPath.current = remembered;
        setSaveTarget(remembered);
      } else {
        hydratedPath.current = null;
        const remote = await loadDocument(documentPath);
        if (!active) return;
        if (isLccPmDocument(remote)) apply(remote);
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
      setAnalysis(null);
      void postCalculation<LccResult>("/api/calculate/lcc-pm", { document: record, selectedKey: periodKey }, controller.signal)
        .then(result => { if (!controller.signal.aborted) setAnalysis(result); })
        .catch(() => { if (!controller.signal.aborted) setNotice("Unable to calculate LCC-PM analysis."); });
    }, 60);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [record, periodKey, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const next = snapshot();
    void saveLccPm(next, saveTarget ?? undefined);
    if (saveTarget && hydratedPath.current === saveTarget) queueDocumentSave(saveTarget, next);
  }, [record, hydrated, saveTarget]);

  // A brand-new, unsaved document starts from the project Data Register.
  useEffect(() => {
    if (!hydrated || autoSeeded.current || !defaults) return;
    if (hydratedPath.current !== "" || record.assets.length || !register.length) return;
    autoSeeded.current = true;
    setRecord(current => ({ ...current, assets: register.map(asset => pmAssetFromRegisterClient(asset, defaults, current.inputs)) }));
    setNotice(`Imported ${register.length} asset${register.length === 1 ? "" : "s"} from the Data Register.`);
  }, [hydrated, register, record.assets.length, defaults]);

  useEffect(() => {
    if (!analysis) return;
    const rows: ExportRow[] = analysis.assets.map(result => {
      const asset = record.assets.find(candidate => candidate.id === result.id);
      return {
        tag: result.tag,
        description: result.description,
        pmTasks: asset && asset.pmTasks.length
          ? asset.pmTasks.map(task => `${task.name} × ${task.frequencyPerYear}/yr`).join("; ")
          : "—",
        acquisition: result.acquisition.toFixed(2),
        npv: result.selectedNpv.toFixed(2),
      };
    });
    onReportChange?.(rows);
  }, [analysis, record.assets, onReportChange]);

  function snapshot(): LccPmDocument {
    return { ...record, inputs: { ...(defaults?.inputs ?? FALLBACK_LCC_INPUTS), ...record.inputs } };
  }

  function updateOptions(patch: Partial<LccInputs>) {
    setRecord(current => ({ ...current, inputs: { ...current.inputs, ...patch } }));
  }

  function updateAsset(id: string, patch: Partial<LccPmAsset>) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === id ? { ...asset, ...patch } : asset),
    }));
  }

  function updateTask(assetId: string, taskId: string, patch: Partial<LccPmTask>) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === assetId
        ? { ...asset, pmTasks: asset.pmTasks.map(task => task.id === taskId ? { ...task, ...patch } : task) }
        : asset),
    }));
  }

  function updateTaskWorksheet(assetId: string, taskId: string, patch: Partial<LccPmWorksheet>) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === assetId
        ? { ...asset, pmTasks: asset.pmTasks.map(task => task.id === taskId ? { ...task, worksheet: { ...DEFAULT_PM_WORKSHEET, ...task.worksheet, ...patch } } : task) }
        : asset),
    }));
  }

  function addTask(assetId: string) {
    if (!defaults) return;
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === assetId
        ? { ...asset, pmTasks: [...asset.pmTasks, makePmTask(defaults.pmTask, current.inputs)] }
        : asset),
    }));
  }

  function removeTask(assetId: string, taskId: string) {
    setRecord(current => ({
      ...current,
      assets: current.assets.map(asset => asset.id === assetId
        ? { ...asset, pmTasks: asset.pmTasks.filter(task => task.id !== taskId) }
        : asset),
    }));
  }

  function addAsset() {
    if (!defaults) return;
    setRecord(current => {
      const asset = emptyPmAssetClient(defaults, current.inputs);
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
        return pmAssetFromRegisterClient(asset, defaults, current.inputs);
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

  function assetSortValue(asset: LccPmAsset, key: string): string | number {
    switch (key) {
      case "tag": return asset.tag;
      case "description": return asset.description;
      case "system": return asset.system;
      case "qty": return asset.qty;
      case "lambda": return asset.lambda;
      case "mttr": return asset.mttr;
      case "tasks": return asset.pmTasks.length;
      default: return "";
    }
  }

  const visibleAssets = sortRowsBy(
    record.assets.filter((asset) =>
      `${asset.tag} ${asset.description} ${asset.system}`.toLowerCase().includes(tableQuery.toLowerCase()) &&
      excelFilterMatches(tagFilter, asset.tag) &&
      excelFilterMatches(descriptionFilter, asset.description) &&
      excelFilterMatches(systemFilter, asset.system) &&
      excelFilterMatches(quantityFilter, asset.qty) &&
      excelFilterMatches(lambdaFilter, asset.lambda) &&
      excelFilterMatches(mttrFilter, asset.mttr) &&
      excelFilterMatches(tasksFilter, asset.pmTasks.length),
    ),
    tableSort,
    assetSortValue,
  );

  function visibleTasksFor(asset: LccPmAsset) {
    return sortRowsBy(
      asset.pmTasks.filter((task) =>
        excelFilterMatches(taskFilters.name ?? "", task.name) &&
        excelFilterMatches(taskFilters.frequency ?? "", task.frequencyPerYear) &&
        excelFilterMatches(taskFilters.labourHours ?? "", task.labourHours) &&
        excelFilterMatches(taskFilters.labourRate ?? "", task.labourRate) &&
        excelFilterMatches(taskFilters.material ?? "", task.materialCost) &&
        excelFilterMatches(taskFilters.downtimeHours ?? "", task.downtimeHours) &&
        excelFilterMatches(taskFilters.downtimeRate ?? "", task.downtimeCostPerHour) &&
        excelFilterMatches(taskFilters.support ?? "", task.supportCost) &&
        excelFilterMatches(taskFilters.active ?? "", task.active ? "Yes" : "No"),
      ),
      taskSorts[asset.id] ?? null,
      pmTaskSortValue,
    );
  }
  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  const saveName = saveTarget?.split("/").pop() || "Untitled LCC-PM";

  function formatValue(value: number, digits = 2) {
    if (!Number.isFinite(value)) return "—";
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude >= 1e6 || magnitude < 1e-3) return value.toExponential(3);
    return value.toLocaleString("en-US", { maximumFractionDigits: digits });
  }

  function formatCurrency(value: number) {
    if (!Number.isFinite(value)) return "—";
    /* Currency is never shown in scientific notation: whole euros once the
       value reaches seven figures, cents below that. */
    return Math.abs(value) >= 1e6
      ? value.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  if (!analysis) return <section className="lcc-workbench"><div className="workspace-empty">Calculating analysis…</div></section>;

  return (
    <section className="lcc-pm-workbench">
      {analysis.ok && <ModuleKpis
        ariaLabel="Life cycle cost headline results"
        metrics={[
          { symbol: "NPV", name: "Total life cycle cost", value: formatCurrency(analysis.selected.npv), primary: true },
          { symbol: "ΣC", name: "Undiscounted total", value: formatCurrency(analysis.selected.undiscounted), primary: true },
          { symbol: "EAC", name: "Equivalent annual cost", value: formatCurrency(analysis.selected.eac), unit: "/yr" },
          { symbol: "€/h", name: "Cost per operating hour", value: formatCurrency(analysis.selected.costPerOperatingHour) },
        ]}
      />}
      <header className="lcc-pm-toolbar">
        <label className="lcc-pm-inline-field">Discount %
          <select value={String(record.inputs.discountRate)} onChange={event => updateOptions({ discountRate: Number(event.target.value) })}>
            <option value="3">3%</option>
            <option value="4">4%</option>
            <option value="5">5%</option>
            <option value="7">7%</option>
            <option value="10">10%</option>
          </select>
        </label>

        <label className="lcc-pm-inline-field">Escalation %
          <select value={String(record.inputs.escalationRate)} onChange={event => updateOptions({ escalationRate: Number(event.target.value) })}>
            <option value="1">1%</option>
            <option value="2">2%</option>
            <option value="3">3%</option>
            <option value="5">5%</option>
          </select>
        </label>

        <label className="lcc-pm-inline-field">Horizon
          <select value={periodKey} onChange={event => setPeriodKey(event.target.value as LccPeriodKey)}>
            {PERIOD_OPTIONS.map(period => <option key={period.key} value={period.key}>{period.label}</option>)}
          </select>
        </label>

        {periodKey === "custom" && (
          <label className="lcc-pm-inline-field">Custom years
            <input type="number" min="0.1" step="0.1" value={String(record.inputs.customHorizonYears)} onChange={event => updateOptions({ customHorizonYears: numberValue(event.target.value, 0.1) })}/>
          </label>
        )}

        <label className="lcc-pm-inline-field">Hours/yr
          <input type="number" min="0" step="1" value={String(record.inputs.operatingHoursPerYear)} onChange={event => updateOptions({ operatingHoursPerYear: numberValue(event.target.value) })} placeholder="e.g. 8760"/>
        </label>

        <label className="lcc-pm-inline-field">Overhead %
          <input type="number" min="0" step="1" value={String(record.inputs.overheadRate)} onChange={event => updateOptions({ overheadRate: numberValue(event.target.value) })}/>
        </label>

        <label className="lcc-pm-inline-field">Residual risk
          <input type="number" min="0" step="100" value={String(record.inputs.residualRiskPerYear)} onChange={event => updateOptions({ residualRiskPerYear: numberValue(event.target.value) })} placeholder="e.g. 0"/>
        </label>

        <span className="lcc-pm-toolbar-spacer"/>

        <button type="button" className="lcc-pm-button" onClick={addAsset} disabled={saving}>
          <Icons.plus/><span>Add Asset</span>
        </button>
        <button type="button" className="lcc-pm-button" onClick={() => void saveNow()} disabled={saving}>
          <Icons.save/><span>{saving ? "Saving…" : "Save"}</span>
        </button>
        <button type="button" className="lcc-pm-button primary" onClick={() => setSaveOpen(true)}>
          <Icons.download/><span>Save as</span>
        </button>
      </header>

      {notice && <div className="lcc-pm-statusbar notice-only"><button type="button" className="lcc-pm-notice" onClick={() => setNotice("")}>{notice}</button></div>}

      <div className="lcc-pm-layout">
        <aside className="lcc-pm-input-panel">
          <div className="lcc-pm-panel-head">
            <div><strong>Preventive-maintenance register</strong><span>Use one Quantity value per part; open a task to edit its maintenance line.</span></div>
            <label className="module-table-filter"><span>Filter assets</span><input value={tableQuery} onChange={event => setTableQuery(event.target.value)} placeholder="Tag or description"/></label><button type="button" className="lcc-pm-button small" onClick={importRegister} disabled={registerLoading}>
              <Icons.table/><span>{registerLoading ? "Loading…" : "Import"}</span>
            </button>
          </div>

          <div className="lcc-pm-table-scroll">
            <table className="lcc-pm-data-table">
              <colgroup>
                <col style={{ width: 40 }} />
                <col style={{ width: 104 }} />
                <col style={{ width: 228 }} />
                <col style={{ width: 148 }} />
                <col style={{ width: 68 }} />
                <col style={{ width: 104 }} />
                <col style={{ width: 72 }} />
                <col style={{ width: 116 }} />
                <col style={{ width: 34 }} />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>Line</th>
                  <th><ExcelColumnFilter label="P/N" values={record.assets.map(asset => asset.tag)} value={tagFilter} onChange={setTagFilter} onSort={direction => setTableSort({ key: "tag", direction })}/></th>
                  <th><ExcelColumnFilter label="Description" values={record.assets.map(asset => asset.description)} value={descriptionFilter} onChange={setDescriptionFilter} onSort={direction => setTableSort({ key: "description", direction })}/></th>
                  <th><ExcelColumnFilter label="System / coach type" values={record.assets.map(asset => asset.system)} value={systemFilter} onChange={setSystemFilter} onSort={direction => setTableSort({ key: "system", direction })}/></th>
                  <th><ExcelColumnFilter label="Quantity" values={record.assets.map(asset => asset.qty)} value={quantityFilter} onChange={setQuantityFilter} numeric onSort={direction => setTableSort({ key: "qty", direction })}/></th>
                  <th><ExcelColumnFilter label="Failure rate (λ)" values={record.assets.map(asset => asset.lambda)} value={lambdaFilter} onChange={setLambdaFilter} numeric onSort={direction => setTableSort({ key: "lambda", direction })}/></th>
                  <th><ExcelColumnFilter label="Repair time (h)" values={record.assets.map(asset => asset.mttr)} value={mttrFilter} onChange={setMttrFilter} numeric onSort={direction => setTableSort({ key: "mttr", direction })}/></th>
                  <th><ExcelColumnFilter label="Maintenance task line" values={record.assets.map(asset => asset.pmTasks.length)} value={tasksFilter} onChange={setTasksFilter} numeric onSort={direction => setTableSort({ key: "tasks", direction })}/></th>
                  <th data-no-resize></th>
                  <th className="lcc-pm-filler" data-no-resize aria-hidden="true"/>
                </tr>
              </thead>
              <tbody>
                {visibleAssets.map((asset, index) => (
                  <Fragment key={asset.id}>
                    <tr>
                      <td>{index + 1}</td>
                      <td>{asset.tag}</td>
                      <td><input type="text" value={asset.description} onChange={event => updateAsset(asset.id, { description: event.target.value })} aria-label={`Description for ${asset.tag}`}/></td>
                      <td>{asset.system}</td>
                      <td><input type="number" min="1" step="1" value={String(asset.qty)} onChange={event => updateAsset(asset.id, { qty: numberValue(event.target.value, 1) })} aria-label={`Quantity for ${asset.tag}`}/></td>
                      <td><input type="number" min="0" step="0.000001" value={String(asset.lambda)} onChange={event => updateAsset(asset.id, { lambda: numberValue(event.target.value) })} aria-label={`Failure rate for ${asset.tag}`}/></td>
                      <td><input type="number" min="0" step="0.1" value={String(asset.mttr)} onChange={event => updateAsset(asset.id, { mttr: numberValue(event.target.value) })} aria-label={`MTTR for ${asset.tag}`}/></td>
                      <td>
                        <button type="button" className="lcc-pm-task-toggle" onClick={() => setExpanded(expanded === asset.id ? null : asset.id)} aria-expanded={expanded === asset.id}>
                          {asset.pmTasks.length} task{asset.pmTasks.length === 1 ? "" : "s"} {expanded === asset.id ? "▾" : "▸"}
                        </button>
                      </td>
                      <td><button type="button" className="lcc-pm-row-delete" onClick={() => removeAsset(asset.id)} aria-label={`Remove ${asset.tag}`}><Icons.trash/></button></td>
                      <td className="lcc-pm-filler" aria-hidden="true"/>
                    </tr>
                    {expanded === asset.id && (
                      <tr className="lcc-pm-task-row">
                        <td colSpan={10}>
                          <div className="lcc-pm-task-editor">
                            <fieldset>
                              <legend>Asset costs ({record.inputs.currency})</legend>
                              <label>Unit acquisition
                                <input type="number" min="0" step="100" value={String(asset.unitAcquisitionCost)} onChange={event => updateAsset(asset.id, { unitAcquisitionCost: numberValue(event.target.value) })}/>
                              </label>
                              <label>Installation
                                <input type="number" min="0" step="100" value={String(asset.installationCost)} onChange={event => updateAsset(asset.id, { installationCost: numberValue(event.target.value) })}/>
                              </label>
                              <label>Disposal
                                <input type="number" min="0" step="100" value={String(asset.disposalCost)} onChange={event => updateAsset(asset.id, { disposalCost: numberValue(event.target.value) })}/>
                              </label>
                              <label>Support / year
                                <input type="number" min="0" step="100" value={String(asset.supportCostPerYear)} onChange={event => updateAsset(asset.id, { supportCostPerYear: numberValue(event.target.value) })}/>
                              </label>
                            </fieldset>

                            <table className="lcc-pm-task-table">
                              <thead>
                                <tr>
                                  <th><ExcelColumnFilter label="PM task" values={asset.pmTasks.map(task => task.name)} value={taskFilters.name ?? ""} onChange={value => setTaskFilters(current => ({ ...current, name: value }))} onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "name", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Per year" values={asset.pmTasks.map(task => task.frequencyPerYear)} value={taskFilters.frequency ?? ""} onChange={value => setTaskFilters(current => ({ ...current, frequency: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "frequency", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Labour h" values={asset.pmTasks.map(task => task.labourHours)} value={taskFilters.labourHours ?? ""} onChange={value => setTaskFilters(current => ({ ...current, labourHours: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "labourHours", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Labour €/h" values={asset.pmTasks.map(task => task.labourRate)} value={taskFilters.labourRate ?? ""} onChange={value => setTaskFilters(current => ({ ...current, labourRate: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "labourRate", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Material €" values={asset.pmTasks.map(task => task.materialCost)} value={taskFilters.material ?? ""} onChange={value => setTaskFilters(current => ({ ...current, material: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "material", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Downtime h" values={asset.pmTasks.map(task => task.downtimeHours)} value={taskFilters.downtimeHours ?? ""} onChange={value => setTaskFilters(current => ({ ...current, downtimeHours: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "downtimeHours", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Downtime €/h" values={asset.pmTasks.map(task => task.downtimeCostPerHour)} value={taskFilters.downtimeRate ?? ""} onChange={value => setTaskFilters(current => ({ ...current, downtimeRate: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "downtimeRate", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Support €" values={asset.pmTasks.map(task => task.supportCost)} value={taskFilters.support ?? ""} onChange={value => setTaskFilters(current => ({ ...current, support: value }))} numeric onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "support", direction } }))}/></th>
                                  <th><ExcelColumnFilter label="Active" values={["No", "Yes"]} value={taskFilters.active ?? ""} onChange={value => setTaskFilters(current => ({ ...current, active: value }))} onSort={direction => setTaskSorts(current => ({ ...current, [asset.id]: { key: "active", direction } }))}/></th>
                                  <th data-no-resize></th>
                                </tr>
                              </thead>
                              <tbody>
                                {visibleTasksFor(asset).map(task => (
                                  <tr key={task.id}>
                                    <td><input value={task.name} onChange={event => updateTask(asset.id, task.id, { name: event.target.value })} aria-label="PM task name"/></td>
                                    <td><input type="number" min="0" step="0.5" value={String(task.frequencyPerYear)} onChange={event => updateTask(asset.id, task.id, { frequencyPerYear: numberValue(event.target.value) })}/></td>
                                    <td><input type="number" min="0" step="0.5" value={String(task.labourHours)} onChange={event => updateTask(asset.id, task.id, { labourHours: numberValue(event.target.value) })}/></td>
                                    <td><input type="number" min="0" step="1" value={String(task.labourRate)} onChange={event => updateTask(asset.id, task.id, { labourRate: numberValue(event.target.value) })}/></td>
                                    <td><input type="number" min="0" step="1" value={String(task.materialCost)} onChange={event => updateTask(asset.id, task.id, { materialCost: numberValue(event.target.value) })}/></td>
                                    <td><input type="number" min="0" step="0.1" value={String(task.downtimeHours)} onChange={event => updateTask(asset.id, task.id, { downtimeHours: numberValue(event.target.value) })}/></td>
                                    <td><input type="number" min="0" step="10" value={String(task.downtimeCostPerHour)} onChange={event => updateTask(asset.id, task.id, { downtimeCostPerHour: numberValue(event.target.value) })}/></td>
                                    <td><input type="number" min="0" step="1" value={String(task.supportCost)} onChange={event => updateTask(asset.id, task.id, { supportCost: numberValue(event.target.value) })}/></td>
                                    <td><input type="checkbox" checked={task.active} onChange={event => updateTask(asset.id, task.id, { active: event.target.checked })} aria-label="Task active"/></td>
                                    <td><button type="button" className="lcc-pm-row-delete" onClick={() => removeTask(asset.id, task.id)} aria-label="Remove PM task"><Icons.trash/></button></td>
                                  </tr>
                                ))}
                                {!visibleTasksFor(asset).length && <tr><td colSpan={10} className="lcc-pm-table-empty">{asset.pmTasks.length ? "No PM tasks match these filters." : "No PM tasks yet."}</td></tr>}
                              </tbody>
                            </table>
                            <button type="button" className="lcc-pm-add-row" onClick={() => addTask(asset.id)}><Icons.plus/><span> Add PM task</span></button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                {!visibleAssets.length && <tr><td colSpan={10} className="lcc-pm-table-empty">{record.assets.length ? "No assets match these filters." : "No assets. Import the Data Register or add an asset manually."}</td></tr>}
              </tbody>
            </table>
          </div>

          <button type="button" className="lcc-pm-add-row" onClick={addAsset}><Icons.plus/><span> Add asset</span></button>
        </aside>

        <div className="lcc-pm-main">
          <section className="lcc-pm-results-panel lcc-summary">
            {analysis.ok ? (
              <>
                <div className="lcc-pm-period-table">
                  <h3>LCC by selectable period</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Period</th>
                        <th>Years</th>
                        <th>Cost</th>
                        <th>NPV</th>
                        <th>EAC</th>
                        <th>€/h</th>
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

                <div className="lcc-pm-categories">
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

                <div className="lcc-pm-stages">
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
                  <div className="lcc-pm-sensitivity">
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
                  <div className="lcc-pm-warnings" role="status">
                    <strong>Model checks</strong>
                    <ul>{analysis.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                )}
              </>
            ) : (
              <div className="lcc-pm-empty">
                <strong>No LCC result</strong>
                <p>Import the Data Register or add an asset to start the preventive-maintenance life-cycle cost.</p>
              </div>
            )}
          </section>
        </div>
      </div>

      <SaveDialog
        open={saveOpen}
        kind="lccpm"
        defaultFolder={saveFolder}
        defaultName={saveName}
        data={snapshot()}
        onClose={() => setSaveOpen(false)}
        onSaved={handleSaved}
      />
    </section>
  );
}

