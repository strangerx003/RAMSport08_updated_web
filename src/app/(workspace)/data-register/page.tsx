"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import AppShell from "@/components/layout/AppShell";
import ExportDialog from "@/components/reporting/ExportDialog";
import { componentAvailabilityPercent, failuresInTime, meanTimeBetweenFailures } from "@/lib/analysis-types";
import { Icons } from "@/lib/icons";
import { useDocumentContext } from "@/lib/document-context";
import { loadDocument, queueDocumentSave } from "@/services/documents/client";
import { Asset, isAssetList, readAssets, saveAssets, starterAssets } from "@/data/workspace";
import { notifyError } from "@/lib/notify";
import { ExcelColumnFilter, excelFilterMatches } from "@/components/ui/excel-column-filter";
import { SheetFormatBar } from "@/components/ui/sheet-format-bar";
import { RateFormatToggle, RateInput, useRateDisplay } from "@/components/ui/rate-format-toggle";
import { formatRate } from "@/lib/rate-format";
import { formatNumberValue, useCellFormat, type CellFormat } from "@/lib/cell-format";

type ColumnKey = keyof Asset | "mtbf" | "availability" | "fit" | "filler";
type SortDirection = "asc" | "desc";
type SortState = { key: ColumnKey; direction: SortDirection } | null;
const NUMERIC_COLUMNS: ColumnKey[] = ["qty", "lambda", "mttr", "mission", "mtbf", "fit", "availability"];

/** Columns of the register grid. `width` is the default; every column can be
  *  resized by dragging the header edge (Excel-style) and double-clicking the
  *  edge restores the default. The trailing filler column has no fixed width:
  *  it absorbs spare pane width so the data columns keep their own widths. */
const tableColumns: { key: ColumnKey; label: string; width?: number; computed?: boolean }[] = [
  { key: "tag", label: "Component ID", width: 128 },
  { key: "description", label: "Description", width: 184 },
  { key: "system", label: "System", width: 104 },
  { key: "qty", label: "Qty", width: 60 },
  { key: "lambda", label: "Failure rate (λ)", width: 116 },
  { key: "mttr", label: "MTTR (hr)", width: 82 },
  { key: "mission", label: "Mission (hr)", width: 92 },
  { key: "availability", label: "Availability", width: 102, computed: true },
  { key: "status", label: "Status", width: 112 },
  // Trailing filler column absorbs spare pane width so every data column keeps
  // its own exact width. STRICT RULE: resizing one column never moves another.
  { key: "filler", label: "" },
];

/** Every register field is exported, including the derived reliability figures. */
const exportColumns: { key: ColumnKey; label: string; width: number }[] = [
  { key: "tag", label: "Component ID", width: 150 },
  { key: "description", label: "Description", width: 250 },
  { key: "system", label: "System", width: 150 },
  { key: "qty", label: "Quantity", width: 90 },
  { key: "lambda", label: "Failure rate (λ)", width: 155 },
  { key: "mtbf", label: "MTBF (hr)", width: 135 },
  { key: "mttr", label: "MTTR (hr)", width: 110 },
  { key: "availability", label: "Availability", width: 135 },
  { key: "fit", label: "FIT", width: 110 },
  { key: "mission", label: "Operating time (hr)", width: 145 },
  { key: "status", label: "Status", width: 125 },
];

function parseCsvLine(line: string) {
  const values: string[] = [];
  let value = "", quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index += 1; }
      else quoted = !quoted;
    } else if (character === "," && !quoted) { values.push(value.trim()); value = ""; }
    else value += character;
  }
  values.push(value.trim());
  return values;
}

const aliases: Record<string, keyof Asset> = {
  id: "id", componentid: "tag", assetid: "tag", lruid: "tag", tag: "tag",
  description: "description", component: "description", name: "description",
  system: "system", subsystem: "system", quantity: "qty", qty: "qty",
  lambda: "lambda", failurerate: "lambda", failurerateh: "lambda",
  mttr: "mttr", mission: "mission", missiontime: "mission", operatingtime: "mission",
  criticality: "criticality", status: "status",
};

/** Representation used for a numeric column. Failure rate (λ) has its own
 *  scientific/default ↔ 0.000 toolbar control independent of the global
 *  worksheet format. Quantity is a plain whole number, and MTTR and mission
 *  time are normal hour values. */
function numberFormatFor(key: ColumnKey, format: CellFormat) {
  if (key === "qty") return { style: "number" as const, decimals: 0 };
  if (key === "mission") return { style: "number" as const, decimals: 0 };
  if (key === "mttr") return { style: "number" as const, decimals: 2 };
  return { style: "number" as const, decimals: format.decimals };
}

/** Editable numeric cell: keeps the formatted display while the analyst is
 *  editing (so scientific notation does not jump to a raw decimal on click)
 *  and commits the parsed value on blur or Enter. Escape restores the cell. */
function NumberCell({ value, format, style, decimals, onCommit }: {
  value: number;
  format: CellFormat;
  style: CellFormat["style"];
  decimals: number;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelEdit = useRef(false);
  const display = draft ?? formatNumberValue(value, format, { style, decimals });
  function commitDraft() {
    if (cancelEdit.current) { cancelEdit.current = false; setDraft(null); return; }
    if (draft === null) return;
    const text = draft.replace(/,/g, "").trim();
    setDraft(null);
    if (!text) return;
    const parsed = Number(text);
    if (Number.isFinite(parsed)) onCommit(parsed);
  }
  return (
    <input
      value={display}
      inputMode="decimal"
      title={display}
      onFocus={() => { cancelEdit.current = false; }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commitDraft}
      onKeyDown={(event) => {
        if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
        else if (event.key === "Escape") { cancelEdit.current = true; setDraft(null); event.currentTarget.blur(); }
      }}
    />
  );
}

/** Editable text cell. With wrap text on it becomes a self-sizing textarea,
 *  so long descriptions use a second (or third) line instead of being clipped.
 *  The height is measured from scrollHeight and refreshed whenever the column
 *  width changes, so resizing a column reflows wrapped text without cutting it. */
function TextCell({ value, wrap, onCommit }: { value: string; wrap: boolean; onCommit: (next: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!wrap) return;
    const element = ref.current;
    if (!element) return;
    const resize = () => {
      element.style.setProperty("height", "auto", "important");
      const borders = element.offsetHeight - element.clientHeight;
      element.style.setProperty("height", `${element.scrollHeight + Math.max(0, borders)}px`, "important");
    };
    resize();
    const cell = element.parentElement;
    if (!cell || typeof ResizeObserver === "undefined") return;
    let lastWidth = cell.getBoundingClientRect().width;
    const observer = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width ?? lastWidth;
      if (Math.abs(width - lastWidth) < 0.5) return;
      lastWidth = width;
      resize();
    });
    observer.observe(cell);
    return () => observer.disconnect();
  }, [value, wrap]);
  if (!wrap) return <input value={value} title={value} onChange={(event) => onCommit(event.target.value)} />;
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      title={value}
      spellCheck={false}
      onChange={(event) => onCommit(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
    />
  );
}

export default function DataRegister() {
  const document = useDocumentContext("data");
  const [rows, setRows] = useState<Asset[]>(starterAssets);
  const [selectedRow, setSelectedRow] = useState(0);
  const [query, setQuery] = useState("");
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeKind, setNoticeKind] = useState<"success" | "error">("success");
  const [filters, setFilters] = useState<Partial<Record<ColumnKey, string>>>({});
  const [sort, setSort] = useState<SortState>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { format } = useCellFormat();
  const rate = useRateDisplay("lambda");

  /** Live column widths, seeded from the defaults in `tableColumns`. Resizing
    *  is a session UI preference; the register data itself stays server-side. */
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() =>
    Object.fromEntries(tableColumns.filter(column => column.width).map(column => [column.key as string, column.width as number])));
  const [resizing, setResizing] = useState(false);
  const resizeDrag = useRef<{ key: ColumnKey; startX: number; startWidth: number } | null>(null);

  const MIN_COLUMN_WIDTH = 44;
  const MAX_COLUMN_WIDTH = 480;

  function beginColumnResize(key: ColumnKey, event: ReactMouseEvent<HTMLSpanElement>) {
    if (key === "filler") return;
    event.preventDefault();
    event.stopPropagation();
    resizeDrag.current = { key, startX: event.clientX, startWidth: columnWidths[key] ?? 0 };
    setResizing(true);
    const onMove = (move: MouseEvent) => {
      const drag = resizeDrag.current;
      if (!drag) return;
      const next = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, drag.startWidth + (move.clientX - drag.startX)));
      setColumnWidths(current => (current[drag.key as string] === next ? current : { ...current, [drag.key as string]: next }));
    };
    const onUp = () => {
      resizeDrag.current = null;
      setResizing(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function resetColumnWidth(key: ColumnKey) {
    const column = tableColumns.find(entry => entry.key === key);
    if (!column?.width) return;
    setColumnWidths(current => ({ ...current, [key as string]: column.width as number }));
  }

  function autoFitColumn(key: ColumnKey) {
    const column = tableColumns.find(entry => entry.key === key);
    if (!column?.width) return;
    const values = rows.map(row => valueFor(row, key));
    const widest = Math.max(column.label.length, ...values.map(value => value.length));
    setColumnWidths(current => ({ ...current, [key as string]: Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, widest * 8 + 28)) }));
  }

  useEffect(() => {
    let active = true;
    setLoadedPath(null);
    void (async () => {
      const snapshot = await readAssets(document?.path);
      if (!active) return;
      setRows(snapshot);
      if (!document?.path) { setLoadedPath(""); return; }
      const remote = await loadDocument(document.path);
      if (!active) return;
      if (isAssetList(remote)) setRows(remote);
      setLoadedPath(document.path);
    })();
    return () => { active = false; };
  }, [document?.path]);

  useEffect(() => {
    if (loadedPath !== (document?.path ?? "")) return;
    void saveAssets(rows, document?.path);
    if (document?.path) queueDocumentSave(document.path, rows);
  }, [loadedPath, rows, document?.path]);

  useEffect(() => {
    if (loadedPath !== (document?.path ?? "")) return;
    void saveAssets(rows, document?.path);
    if (document?.path) queueDocumentSave(document.path, rows);
  }, [loadedPath, rows, document?.path]);

  const filtered = useMemo(() => {
    const matching = rows.filter(
      (row) =>
        Object.values(row).join(" ").toLowerCase().includes(query.toLowerCase()) &&
        Object.entries(filters).every(([key, filter]) =>
          excelFilterMatches(filter ?? "", valueFor(row, key as ColumnKey)),
        ),
    );
    if (!sort) return matching;
    return [...matching].sort((first, second) => {
      const firstValue = valueFor(first, sort.key);
      const secondValue = valueFor(second, sort.key);
      const comparison = NUMERIC_COLUMNS.includes(sort.key)
        ? Number(firstValue.replace(/[,%]/g, "")) - Number(secondValue.replace(/[,%]/g, ""))
        : firstValue.localeCompare(secondValue, undefined, { numeric: true, sensitivity: "base" });
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [rows, query, filters, sort, format, rate.mode]);
  const exportRows = useMemo(() => rows.map(row => Object.fromEntries(exportColumns.map(column => [column.key, valueFor(row, column.key)]))), [rows, format, rate.mode]);

  function valueFor(row: Asset, key: ColumnKey) {
    if (key === "filler") return "";
    if (key === "lambda") return formatRate(row.lambda, rate.mode);
    if (key === "mtbf") return row.lambda ? formatNumberValue(meanTimeBetweenFailures(row.lambda), format, { style: "number", decimals: 0 }) : "—";
    if (key === "availability") {
      const availability = componentAvailabilityPercent(row);
      const numeric = Number(availability.replace("%", ""));
      return Number.isFinite(numeric) ? `${numeric.toFixed(4)}%` : availability;
    }
    if (key === "fit") return formatNumberValue(failuresInTime(row.lambda), format, { style: "number", decimals: 0 });
    if (["qty", "mttr", "mission"].includes(key)) return formatNumberValue(Number(row[key]), format, numberFormatFor(key, format));
    return String(row[key]);
  }

  function update(rowIndex: number, key: keyof Asset, value: string) {
    const numeric = ["qty", "lambda", "mttr", "mission"].includes(key);
    const target = filtered[rowIndex];
    if (!target) return;
    setRows(current => {
      const next = current.map(row => row.id === target.id ? { ...row, [key]: numeric ? Number(value) : value } : row);
      return next;
    });
  }

  function addRow() {
    setRows(current => [...current, { id: crypto.randomUUID(), tag: `NEW-${String(current.length + 1).padStart(3, "0")}`, description: "New component", system: "Unassigned", qty: 1, lambda: 0, mttr: 0, mission: 8760, criticality: "Operational", status: "Draft" }]);
    setSelectedRow(rows.length);
  }

  function deleteSelected() {
    const target = filtered[selectedRow];
    if (!target) return;
    setRows(current => current.filter(row => row.id !== target.id));
    setSelectedRow(Math.max(0, selectedRow - 1));
  }

  function showNotice(message: string, kind: "success" | "error" = "success") {
    // Import failures are operational errors: report them as toasts. The
    // in-page notice bar stays reserved for completed actions.
    if (kind === "error") { notifyError(message); return; }
    setNotice(message);
    setNoticeKind("success");
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") { showNotice("Import cancelled: choose a CSV file.", "error"); return; }
    try {
    const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2) { showNotice("CSV import requires a header row and at least one component record.", "error"); return; }
    const header = parseCsvLine(lines[0]).map(name => aliases[name.toLowerCase().replace(/[^a-z0-9]/g, "")]);
    if (!header.some(key => key === "tag" || key === "description")) { showNotice("CSV import requires a Component ID or Description column.", "error"); return; }
    const imported = lines.slice(1).map(line => {
      const values = parseCsvLine(line);
      const record: Partial<Asset> = {};
      header.forEach((key, index) => { if (key && values[index] !== undefined) (record as Record<string, string | number>)[key] = ["qty", "lambda", "mttr", "mission"].includes(key) ? Number(values[index]) : values[index]; });
      return record;
    }).filter(record => record.tag || record.description);
    if (!imported.length) { showNotice("No component records were found in the CSV file.", "error"); return; }
    if (imported.some(record => [record.qty, record.lambda, record.mttr, record.mission].some(value => value !== undefined && !Number.isFinite(Number(value))))) { showNotice("CSV import cancelled: one or more numeric values are invalid.", "error"); return; }
    setRows(current => {
      const merged = [...current];
      imported.forEach(record => {
        const match = merged.findIndex(row => row.tag.toLowerCase() === String(record.tag || "").toLowerCase());
        if (match >= 0) merged[match] = { ...merged[match], ...record };
        else merged.push({ id: String(record.id || crypto.randomUUID()), tag: String(record.tag || `COMP-${merged.length + 1}`), description: String(record.description || "Imported component"), system: String(record.system || "Unassigned"), qty: Number(record.qty || 1), lambda: Number(record.lambda || 0), mttr: Number(record.mttr || 0), mission: Number(record.mission || 8760), criticality: String(record.criticality || "Operational"), status: String(record.status || "Draft") });
      });
      return merged;
    });
    showNotice(`${imported.length} component record${imported.length === 1 ? "" : "s"} imported and merged by Component ID.`);
    } catch {
      showNotice("The CSV file could not be read. Check its format and try again.", "error");
    }
  }

  return <AppShell title="Data Register" document={document} documentName={document?.name ?? "Untitled Data Register"} eyebrow="ASSET RELIABILITY DATABASE" actions={<>
    <input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={importCsv}/>
    <button className="secondary-button" onClick={() => fileInput.current?.click()}><Icons.upload/> Import CSV</button>
    <ExportDialog title="RAMS Component Data Register" subtitle={document ? `${document.name} — Reliability and maintainability asset baseline` : "Reliability and maintainability asset baseline"} columns={exportColumns.map(({ key, label, width }) => ({ key, label, width: Math.max(12, Math.round(width / 8)) }))} rows={exportRows}/>
  </>}>
    <section className="register-workbench">
      <header className="register-toolbar">
        <button className="wb-action register-add" onClick={addRow}><Icons.plus/>Add component</button>
        <button className="wb-action" onClick={deleteSelected} disabled={!filtered[selectedRow]}><Icons.trash/>Delete</button>
        <span className="wb-separator"/>
        <label className="register-search"><Icons.search/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Find component, system or tag"/></label>
        <RateFormatToggle kind="lambda" mode={rate.mode} onToggle={() => { setFilters(current => current.lambda ? { ...current, lambda: "" } : current); rate.toggle(); }} />
        <SheetFormatBar/>
        {Object.values(filters).some(Boolean) && <button className="wb-action register-filter-clear" onClick={() => setFilters({})}>Clear filters</button>}
        <span className="register-matches">{filtered.length} of {rows.length}</span>
      </header>
      <div className="register-table-wrap">
        {notice && <div className={`register-notice ${noticeKind}`} role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        <table className={`register-table${resizing ? " resizing" : ""}${format.wrap ? " sheet-wrap" : ""}`}>
          <colgroup>{tableColumns.map(column => <col key={column.key} style={column.key === "filler" ? undefined : { width: columnWidths[column.key as string] ?? column.width }}/>)}</colgroup>
          <thead><tr>{tableColumns.map(column => {
            if (column.key === "filler") return <th key="filler" className="filler" data-no-resize aria-hidden="true"/>;
            return <th key={column.key} className={column.computed ? "computed" : ""}>
              <ExcelColumnFilter
                label={column.label}
                values={rows.map(row => valueFor(row, column.key))}
                value={filters[column.key] ?? ""}
                numeric={NUMERIC_COLUMNS.includes(column.key)}
                onChange={value => setFilters(current => ({ ...current, [column.key]: value }))}
                onSort={direction => setSort({ key: column.key, direction })}
              />
              <span className="col-resizer" role="separator" aria-orientation="vertical" title="Drag to resize · double-click to autofit"
                onMouseDown={event => beginColumnResize(column.key, event)}
                onDoubleClick={() => autoFitColumn(column.key)}/>
            </th>;
          })}</tr></thead>
          <tbody>{filtered.map((row, rowIndex) => <tr key={row.id} className={selectedRow === rowIndex ? "selected" : ""} onClick={() => setSelectedRow(rowIndex)}>
            {tableColumns.map(column => {
              if (column.key === "filler") return <td key="filler" className="filler" aria-hidden="true"/>;
              const raw = column.key in row ? String(row[column.key as keyof Asset]) : valueFor(row, column.key);
              const inputMode = ["lambda", "mttr"].includes(column.key) ? "decimal" : ["qty", "mission"].includes(column.key) ? "numeric" : undefined;
              return <td key={column.key} className={`${column.computed ? "computed" : ""} ${["qty", "lambda", "mttr", "mission", "availability"].includes(column.key) ? "num" : ""}`}>
                {column.computed ? <span>{valueFor(row, column.key)}</span>
                  : column.key === "status" ? <span className={`state-pill state-${raw.toLowerCase().replaceAll(" ", "-")}`}><select className="register-state" value={raw} onChange={event => update(rowIndex, "status", event.target.value)}><option>Draft</option><option>In review</option><option>Validated</option></select></span>
                  : column.key === "lambda" ? <RateInput
                      value={Number(raw)}
                      mode={rate.mode}
                      min={0}
                      onCommit={next => update(rowIndex, "lambda", String(next))}
                      ariaLabel={`Failure rate (λ) for ${row.tag}`}
                    />
                  : ["qty", "mttr", "mission"].includes(column.key) ? <NumberCell
                      value={Number(raw)}
                      format={format}
                      {...numberFormatFor(column.key, format)}
                      onCommit={next => update(rowIndex, column.key as keyof Asset, String(next))}
                    />
                  : <TextCell value={raw} wrap={format.wrap} onCommit={next => update(rowIndex, column.key as keyof Asset, next)}/>
                }</td>;
            })}
          </tr>)}</tbody>
        </table>
        {!filtered.length && <p className="register-empty">{rows.length ? "No component matches this search." : "The register is empty. Add a component or import a CSV file."}</p>}
      </div>
    </section>
  </AppShell>;
}
