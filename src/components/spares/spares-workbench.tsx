"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  emptySpareClient,
  spareFromRegisterClient,
  type SpareItem,
  type SpareItemResult,
  type SparesBootstrap,
  type SparesDocument,
  type SparesInputs,
  type SparesResult,
} from "@/lib/analysis-types";
import { isSparesDocument, loadProjectRegister, readSpares, saveSpares, type Asset } from "@/data/workspace";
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
import { RateFormatToggle, RateInput, useRateDisplay } from "@/components/ui/rate-format-toggle";
import { formatRate } from "@/lib/rate-format";

const FALLBACK_SPARES_INPUTS: SparesInputs = {
  currency: "USD",
  discountRate: 0,
  escalationRate: 0,
  horizonYears: 1,
  operatingHoursPerYear: 1,
  defaultServiceLevel: 0.9,
  defaultProtectionPeriodDays: 1,
  downtimeCostPerHour: 0,
};

function defaultDocument(inputs: SparesInputs): SparesDocument {
  return { formulaVersion: "spares-en50126-3-v1", inputs: { ...inputs }, items: [] };
}

function numberValue(value: string, minimum = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, parsed) : minimum;
}

function itemFromRegister(asset: Asset, defaults: SparesBootstrap["defaults"], inputs: SparesInputs): SpareItem {
  return spareFromRegisterClient(asset, defaults, inputs);
}

export default function SparesWorkbench({ documentPath, onReportChange }: { documentPath?: string; onReportChange?: (rows: ExportRow[]) => void }) {
  const [bootstrap, setBootstrap] = useState<SparesBootstrap | null>(null);
  const defaults = bootstrap?.defaults ?? null;
  const [record, setRecord] = useState<SparesDocument>(() => defaultDocument(FALLBACK_SPARES_INPUTS));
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
  const [qtyFilter, setQtyFilter] = useState("");
  const [lambdaFilter, setLambdaFilter] = useState("");
  const [mttrFilter, setMttrFilter] = useState("");
  const [leadTimeFilter, setLeadTimeFilter] = useState("");
  const [repairFilter, setRepairFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [tableSort, setTableSort] = useState<ExcelSortState>(null);
  const rate = useRateDisplay("lambda");
  const hydratedPath = useRef<string | null>(null);
  const autoSeeded = useRef(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => { setLambdaFilter(""); }, [rate.mode]);

  useEffect(() => {
    setSaveTarget(documentPath ?? null);
  }, [documentPath]);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    void (async () => {
      let metadata: SparesBootstrap | null = null;
      try {
        metadata = await loadAnalysisBootstrap<SparesBootstrap>("spares");
        if (!active) return;
        setBootstrap(metadata);
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : "Could not load spares metadata.");
      }
      const inputs = metadata?.defaults.inputs ?? FALLBACK_SPARES_INPUTS;
      const apply = (next: SparesDocument) => {
        setRecord({ ...next, inputs: { ...inputs, ...next.inputs } });
      };

      if (!documentPath) {
        const saved = await readSpares();
        if (!active) return;
        apply(saved ?? defaultDocument(inputs));
        hydratedPath.current = "";
        setHydrated(true);
        // Resume from the last location used by this module.
        const locations = await readSaveLocations();
        if (!active) return;
        const remembered = locations.spares;
        if (typeof remembered !== "string" || !remembered) return;
        const remote = await loadDocument(remembered);
        if (!active || !isSparesDocument(remote)) return;
        apply(remote);
        hydratedPath.current = remembered;
        setSaveTarget(remembered);
      } else {
        hydratedPath.current = null;
        const remote = await loadDocument(documentPath);
        if (!active) return;
        if (isSparesDocument(remote)) apply(remote);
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

  const [analysis, setAnalysis] = useState<SparesResult | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setAnalysis(null);
      void postCalculation<SparesResult>("/api/calculate/spares", { document: record }, controller.signal)
        .then(result => { if (!controller.signal.aborted) setAnalysis(result); })
        .catch(() => { if (!controller.signal.aborted) setNotice("Unable to calculate spare parts analysis."); });
    }, 60);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [record, hydrated]);
  const resultsById = useMemo(() => new Map((analysis?.items ?? []).map(item => [item.id, item])), [analysis]);

  useEffect(() => {
    if (!hydrated) return;
    const next = snapshot();
    void saveSpares(next, saveTarget ?? undefined);
    if (saveTarget && hydratedPath.current === saveTarget) queueDocumentSave(saveTarget, next);
  }, [record, hydrated, saveTarget]);

  // A brand-new, unsaved document starts from the project Data Register.
  useEffect(() => {
    if (!hydrated || autoSeeded.current || !defaults) return;
    if (hydratedPath.current !== "" || record.items.length || !register.length) return;
    autoSeeded.current = true;
    setRecord(current => ({ ...current, items: register.map(asset => itemFromRegister(asset, defaults, current.inputs)) }));
    setNotice(`Imported ${register.length} item${register.length === 1 ? "" : "s"} from the Data Register.`);
  }, [hydrated, register, record.items.length, defaults]);

  useEffect(() => {
    if (!analysis) return;
    const rows: ExportRow[] = analysis.items.map(result => {
      const item = record.items.find(entry => entry.id === result.id);
      return {
        tag: result.tag,
        description: result.description,
        lambda: item ? formatRate(item.lambda, rate.mode) : "—",
        mttr: (item?.mttr ?? 0).toFixed(1),
        recommendedSpares: Math.round(result.recommendedSpares),
        cycleServiceLevel: `${(result.cycleServiceLevel * 100).toFixed(1)}%`,
      };
    });
    onReportChange?.(rows);
  }, [analysis, record.items, rate.mode, onReportChange]);

  function snapshot(): SparesDocument {
    return {
      ...record,
      inputs: { ...(defaults?.inputs ?? FALLBACK_SPARES_INPUTS), ...record.inputs },
      items: record.items.map(item => ({ ...item, operatingHoursPerYear: record.inputs.operatingHoursPerYear })),
    };
  }

  function updateOptions(patch: Partial<SparesInputs>) {
    setRecord(current => ({ ...current, inputs: { ...current.inputs, ...patch } }));
  }

  function updateItem(id: string, patch: Partial<SpareItem>) {
    setRecord(current => ({
      ...current,
      items: current.items.map(item => item.id === id ? { ...item, ...patch } : item),
    }));
  }

  function addItem() {
    if (!defaults) return;
    setRecord(current => {
      const item = emptySpareClient(defaults, current.inputs);
      return { ...current, items: [...current.items, { ...item, tag: `SPARE-${current.items.length + 1}` }] };
    });
  }

  function removeItem(id: string) {
    setRecord(current => ({ ...current, items: current.items.filter(item => item.id !== id) }));
  }

  function importRegister() {
    if (!defaults) { notifyError("Spares metadata is still loading.", "Try again in a moment."); return; }
    if (registerLoading) { notifyError("The Data Register is still loading.", "Try again in a moment."); return; }
    if (!register.length) { notifyError("The Data Register is empty.", "Add components there first."); return; }
    setRecord(current => {
      const linked = new Map(current.items.filter(item => item.assetId).map(item => [item.assetId as string, item]));
      const manual = current.items.filter(item => !item.assetId);
      const fromRegister = register.map(asset => {
        const existing = linked.get(asset.id);
        if (existing) {
          return {
            ...existing,
            tag: asset.tag,
            description: asset.description,
            system: asset.system,
            criticality: asset.criticality || "Operational",
            qtyInstalled: Math.max(1, Math.round(asset.qty || 1)),
            lambda: asset.lambda || 0.000001,
            mttr: asset.mttr || 2,
          };
        }
        return itemFromRegister(asset, defaults, current.inputs);
      });
      return { ...current, items: [...fromRegister, ...manual] };
    });
    setNotice(`Imported ${register.length} item${register.length === 1 ? "" : "s"} from the Data Register.`);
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

  function spareSortValue(item: SpareItem, key: string): string | number {
    const result = resultsById.get(item.id);
    switch (key) {
      case "tag": return item.tag;
      case "description": return item.description;
      case "system": return item.system;
      case "qty": return item.qtyInstalled;
      case "lambda": return item.lambda;
      case "mttr": return item.mttr;
      case "leadTime": return item.leadTimeDays;
      case "repair": return item.repairTurnaroundDays;
      case "stock": return Math.round(result?.recommendedSpares ?? 0);
      case "risk": return result?.stockoutRisk ?? -1;
      default: return "";
    }
  }

  const visibleItems = sortRowsBy(
    record.items.filter((item) => {
      const result = resultsById.get(item.id);
      return `${item.tag} ${item.description} ${item.system}`.toLowerCase().includes(tableQuery.toLowerCase()) &&
        excelFilterMatches(tagFilter, item.tag) &&
        excelFilterMatches(descriptionFilter, item.description) &&
        excelFilterMatches(systemFilter, item.system) &&
        excelFilterMatches(qtyFilter, item.qtyInstalled) &&
        excelFilterMatches(lambdaFilter, formatRate(item.lambda, rate.mode)) &&
        excelFilterMatches(mttrFilter, item.mttr) &&
        excelFilterMatches(leadTimeFilter, item.leadTimeDays) &&
        excelFilterMatches(repairFilter, item.repairTurnaroundDays) &&
        excelFilterMatches(stockFilter, Math.round(result?.recommendedSpares ?? 0)) &&
        excelFilterMatches(riskFilter, result ? `${(result.stockoutRisk * 100).toFixed(2)}%` : "Pending");
    }),
    tableSort,
    spareSortValue,
  );
  const saveFolder = saveTarget ? saveTarget.split("/").slice(0, -1).join("/") : "";
  const saveName = saveTarget?.split("/").pop() || "Untitled Spares";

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

  if (!analysis) return <section className="spares-workbench"><div className="workspace-empty">Calculating analysis…</div></section>;

  return (
    <section className="spares-workbench">
      {analysis.ok && <ModuleKpis
        ariaLabel="Spare parts headline results"
        metrics={[
          { symbol: "S", name: "Required spares", value: String(Math.round(analysis.totals.recommendedSpares)), primary: true },
          { symbol: "R", name: "Weighted stock-out risk", value: `${((1 - analysis.totals.weightedServiceLevel) * 100).toFixed(2)}%`, primary: true },
          { symbol: "SL", name: "Service level achieved", value: `${(analysis.totals.weightedServiceLevel * 100).toFixed(2)}%` },
          { symbol: "Nf", name: "Annual failures", value: analysis.totals.annualFailures.toFixed(1), unit: "/yr" },
        ]}
      />}
      <header className="spares-toolbar">
        <label className="spares-inline-field">Hours/yr
          <input type="number" min="0" step="1" value={String(record.inputs.operatingHoursPerYear)} onChange={event => updateOptions({ operatingHoursPerYear: numberValue(event.target.value) })} placeholder="e.g. 8760"/>
        </label>

        <label className="spares-inline-field">Max stock-out risk
          <select value={String(Math.round((1 - record.inputs.defaultServiceLevel) * 100))} onChange={event => updateOptions({ defaultServiceLevel: 1 - Number(event.target.value) / 100 })}>
            <option value="10">10%</option>
            <option value="5">5%</option>
            <option value="2">2%</option>
            <option value="1">1%</option>
          </select>
        </label>

        <label className="spares-inline-field">Coverage period (days)
          <input type="number" min="1" step="1" value={String(record.inputs.defaultProtectionPeriodDays)} onChange={event => updateOptions({ defaultProtectionPeriodDays: numberValue(event.target.value, 1) })} placeholder="e.g. 365"/>
        </label>

        <span className="spares-toolbar-spacer"/>

        <button type="button" className="spares-button" onClick={addItem} disabled={saving}>
          <Icons.plus/><span>Add item</span>
        </button>
        <button type="button" className="spares-button" onClick={() => void saveNow()} disabled={saving} aria-busy={saving} data-action-state={saving ? "loading" : notice.startsWith("Saved") ? "success" : undefined}>
          <Icons.save/><span>{saving ? "Saving…" : "Save"}</span>
        </button>
        <button type="button" className="spares-button primary" onClick={() => setSaveOpen(true)}>
          <Icons.download/><span>Save as</span>
        </button>
      </header>

      {notice && <div className="spares-statusbar notice-only"><button type="button" className="spares-notice" onClick={() => setNotice("")}>{notice}</button></div>}

      <div className="spares-layout">
        <aside className="spares-input-panel">
          <div className="spares-panel-head">
            <div><strong>Items</strong><span>Imported from the Data Register or added manually</span></div>
            <label className="module-table-filter"><span>Filter items</span><input value={tableQuery} onChange={event => setTableQuery(event.target.value)} placeholder="Tag, description or system"/></label>
            <RateFormatToggle kind="lambda" mode={rate.mode} onToggle={rate.toggle} className="spares-rate-toggle"/>
            <button type="button" className="spares-button small" onClick={importRegister} disabled={registerLoading}>
              <Icons.table/><span>{registerLoading ? "Loading…" : "Import"}</span>
            </button>
          </div>

          <div className="spares-table-scroll">
            <table className="spares-data-table">
              <colgroup>
                <col style={{ width: 32 }} />
                <col style={{ width: 92 }} />
                <col style={{ width: 168 }} />
                <col style={{ width: 108 }} />
                <col style={{ width: 48 }} />
                <col style={{ width: 92 }} />
                <col style={{ width: 60 }} />
                <col style={{ width: 68 }} />
                <col style={{ width: 64 }} />
                <col style={{ width: 86 }} />
                <col style={{ width: 78 }} />
                <col style={{ width: 32 }} />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>#</th>
                  <th><ExcelColumnFilter label="Tag" values={record.items.map(item => item.tag)} value={tagFilter} onChange={setTagFilter} onSort={direction => setTableSort({ key: "tag", direction })}/></th>
                  <th><ExcelColumnFilter label="Description" values={record.items.map(item => item.description)} value={descriptionFilter} onChange={setDescriptionFilter} onSort={direction => setTableSort({ key: "description", direction })}/></th>
                  <th><ExcelColumnFilter label="System" values={record.items.map(item => item.system)} value={systemFilter} onChange={setSystemFilter} onSort={direction => setTableSort({ key: "system", direction })}/></th>
                  <th><ExcelColumnFilter label="Qty" values={record.items.map(item => item.qtyInstalled)} value={qtyFilter} onChange={setQtyFilter} numeric onSort={direction => setTableSort({ key: "qty", direction })}/></th>
                  <th><ExcelColumnFilter label="λ" values={record.items.map(item => formatRate(item.lambda, rate.mode))} value={lambdaFilter} onChange={setLambdaFilter} numeric onSort={direction => setTableSort({ key: "lambda", direction })}/></th>
                  <th><ExcelColumnFilter label="MTTR (h)" values={record.items.map(item => item.mttr)} value={mttrFilter} onChange={setMttrFilter} numeric onSort={direction => setTableSort({ key: "mttr", direction })}/></th>
                  <th><ExcelColumnFilter label="Lead time (d)" values={record.items.map(item => item.leadTimeDays)} value={leadTimeFilter} onChange={setLeadTimeFilter} numeric onSort={direction => setTableSort({ key: "leadTime", direction })}/></th>
                  <th><ExcelColumnFilter label="Repair (d)" values={record.items.map(item => item.repairTurnaroundDays)} value={repairFilter} onChange={setRepairFilter} numeric onSort={direction => setTableSort({ key: "repair", direction })}/></th>
                  <th><ExcelColumnFilter label="Required stock" values={record.items.map(item => Math.round(resultsById.get(item.id)?.recommendedSpares ?? 0))} value={stockFilter} onChange={setStockFilter} numeric onSort={direction => setTableSort({ key: "stock", direction })}/></th>
                  <th><ExcelColumnFilter label="Risk" values={record.items.map(item => resultsById.has(item.id) ? `${(resultsById.get(item.id)!.stockoutRisk * 100).toFixed(2)}%` : "Pending")} value={riskFilter} onChange={setRiskFilter} onSort={direction => setTableSort({ key: "risk", direction })}/></th>
                  <th data-no-resize></th>
                  <th className="spares-filler" data-no-resize aria-hidden="true"/>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item, index) => {
                  const result: SpareItemResult | undefined = resultsById.get(item.id);
                  return (
                    <Fragment key={item.id}>
                      <tr>
                        <td>{index + 1}</td>
                        <td>{item.tag}</td>
                        <td><input type="text" value={item.description} onChange={event => updateItem(item.id, { description: event.target.value })} aria-label={`Description for ${item.tag}`}/></td>
                        <td>{item.system}</td>
                        <td><input type="number" min="1" step="1" value={String(item.qtyInstalled)} onChange={event => updateItem(item.id, { qtyInstalled: numberValue(event.target.value, 1) })} aria-label={`Installed quantity for ${item.tag}`}/></td>
                        <td><RateInput value={item.lambda} mode={rate.mode} onCommit={lambda => updateItem(item.id, { lambda })} ariaLabel={`Failure rate (λ) for ${item.tag}`}/></td>
                        <td><input type="number" min="0" step="0.1" value={String(item.mttr)} onChange={event => updateItem(item.id, { mttr: numberValue(event.target.value) })} aria-label={`MTTR for ${item.tag}`}/></td>
                        <td><input type="number" min="1" step="1" value={String(item.leadTimeDays)} onChange={event => updateItem(item.id, { leadTimeDays: numberValue(event.target.value, 1) })} aria-label={`Lead time for ${item.tag}`}/></td>
                        <td><input type="number" min="1" step="1" value={String(item.repairTurnaroundDays)} onChange={event => updateItem(item.id, { repairTurnaroundDays: numberValue(event.target.value, 1) })} aria-label={`Repair turnaround for ${item.tag}`}/></td>
                        <td><input type="number" value={result ? String(Math.round(result.recommendedSpares)) : "0"} readOnly aria-label={`Required spare stock for ${item.tag}`}/></td>
                        <td>
                          <button type="button" className="spares-task-toggle" onClick={() => setExpanded(expanded === item.id ? null : item.id)} aria-expanded={expanded === item.id}>
                            {result ? `${(result.stockoutRisk * 100).toFixed(2)}%` : "—"} {expanded === item.id ? "▾" : "▸"}
                          </button>
                        </td>
                        <td><button type="button" className="spares-row-delete" onClick={() => removeItem(item.id)} aria-label={`Remove ${item.tag}`}><Icons.trash/></button></td>
                        <td className="spares-filler" aria-hidden="true"/>
                      </tr>
                      {expanded === item.id && (
                        <tr className="spares-task-row">
                          <td colSpan={13}>
                            <div className="spares-task-editor">
                              <fieldset>
                                <legend>Procurement and cost</legend>
                                <label>Unit cost
                                  <input type="number" min="0" step="100" value={String(item.unitCost)} onChange={event => updateItem(item.id, { unitCost: numberValue(event.target.value) })}/>
                                </label>
                                <label>Holding % / year
                                  <input type="number" min="0" step="1" value={String(item.holdingRate)} onChange={event => updateItem(item.id, { holdingRate: numberValue(event.target.value) })}/>
                                </label>
                                <label>Maximum stock-out risk (%)
                                  <input type="number" min="0.1" max="50" step="0.1" value={String((1 - item.serviceLevel) * 100)} onChange={event => updateItem(item.id, { serviceLevel: Math.max(0.5, Math.min(0.999, 1 - numberValue(event.target.value, 2) / 100)) })}/>
                                </label>
                                <label>Protection period (days)
                                  <input type="number" min="1" step="1" value={String(item.protectionPeriodDays)} onChange={event => updateItem(item.id, { protectionPeriodDays: numberValue(event.target.value, 1) })}/>
                                </label>
                                <label>Obsolescence (years)
                                  <input type="number" min="0" step="1" value={String(item.obsolescenceYears)} onChange={event => updateItem(item.id, { obsolescenceYears: numberValue(event.target.value) })}/>
                                </label>
                                <label>Scrap rate
                                  <input type="number" min="0" max="1" step="0.01" value={String(item.scrapRate)} onChange={event => updateItem(item.id, { scrapRate: Math.min(1, numberValue(event.target.value)) })}/>
                                </label>
                                <label className="spares-check">Repairable
                                  <input type="checkbox" checked={item.repairable} onChange={event => updateItem(item.id, { repairable: event.target.checked })}/>
                                </label>
                                <label className="spares-check">Insurance spare
                                  <input type="checkbox" checked={item.insurance} onChange={event => updateItem(item.id, { insurance: event.target.checked })}/>
                                </label>
                              </fieldset>

                              {result && (
                                <dl className="spares-result-detail">
                                  <div><dt>MTBF</dt><dd>{result.mtbfHours ? `${formatValue(result.mtbfHours, 1)} h` : "—"}</dd></div>
                                  <div><dt>Annual failures</dt><dd>{formatValue(result.annualFailures, 2)}</dd></div>
                                  <div><dt>Pipeline stock</dt><dd>{Math.round(result.pipelineStock)}</dd></div>
                                  <div><dt>Reorder point</dt><dd>{Math.round(result.reorderPoint)}</dd></div>
                                  <div><dt>Fill rate</dt><dd>{(result.fillRate * 100).toFixed(1)}%</dd></div>
                                  <div><dt>Expected backorders</dt><dd>{formatValue(result.expectedBackorders, 2)}</dd></div>
                                  <div><dt>Stockout risk</dt><dd>{(result.stockoutRisk * 100).toFixed(1)}%</dd></div>
                                  <div><dt>Last-time buy</dt><dd>{Math.round(result.lastTimeBuyQty)}</dd></div>
                                  <div><dt>Operational availability</dt><dd>{result.operationalAvailability === null ? "—" : `${(result.operationalAvailability * 100).toFixed(2)}%`}</dd></div>
                                  <div><dt>Spares NPV</dt><dd>{formatCurrency(result.lccNpv)}</dd></div>
                                </dl>
                              )}

                              {result && result.warnings.length > 0 && (
                                <ul className="spares-item-warnings">
                                  {result.warnings.map(warning => <li key={warning}>{warning}</li>)}
                                </ul>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {!visibleItems.length && <tr><td colSpan={13} className="spares-table-empty">{record.items.length ? "No items match these filters." : "No items. Import the Data Register or add an item manually."}</td></tr>}
              </tbody>
            </table>
          </div>

          <button type="button" className="spares-add-row" onClick={addItem}><Icons.plus/><span> Add item</span></button>
        </aside>

        <div className="spares-main">
          <section className="spares-results-panel spares-summary">
            {analysis.ok ? (
              <>
                <div className="spares-criticality">
                  <h3>Required stock by criticality</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Criticality</th>
                        <th>Items</th>
                        <th>Required stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.criticality.map(group => (
                        <tr key={group.key}>
                          <td>{group.label}</td>
                          <td>{group.items}</td>
                          <td>{group.spares.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {analysis.warnings.length > 0 && (
                  <div className="spares-warnings" role="status">
                    <strong>Model checks</strong>
                    <ul>{analysis.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                )}
              </>
            ) : (
              <div className="spares-empty">
                <strong>No spares analysis</strong>
                <p>Import the Data Register or add an item to size the spares and their life-cycle cost.</p>
              </div>
            )}
          </section>
        </div>
      </div>

      <SaveDialog
        open={saveOpen}
        kind="spares"
        defaultFolder={saveFolder}
        defaultName={saveName}
        data={snapshot()}
        onClose={() => setSaveOpen(false)}
        onSaved={handleSaved}
      />
    </section>
  );
}
