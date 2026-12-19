"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FILTER_SEPARATOR = "\u0001";
/** Truthy marker that represents "no values selected". An empty string means
 *  "no filter", which is why selecting zero checkboxes needs its own token. */
export const EXCEL_FILTER_NONE = "\u0001";

export type ExcelSortDirection = "asc" | "desc";
export type ExcelSortState = { key: string; direction: ExcelSortDirection } | null;

/** Decode the value stored by ExcelColumnFilter into the selected raw values. */
export function decodeExcelFilter(value: string): string[] {
  return value && value !== EXCEL_FILTER_NONE ? value.split(FILTER_SEPARATOR) : [];
}

/** Encode one or more selected values for any column filter state. */
export function encodeExcelFilter(values: Iterable<string>): string {
  return Array.from(new Set(Array.from(values, (value) => String(value ?? "")))).join(FILTER_SEPARATOR);
}

/** True when a cell value is part of the column's Excel filter selection. */
export function excelFilterMatches(filter: string, cell: unknown): boolean {
  if (!filter) return true;
  if (filter === EXCEL_FILTER_NONE) return false;
  return decodeExcelFilter(filter).includes(String(cell ?? "").trim());
}

/** Shared comparator used by the column sort items. It understands plain
 *  numbers, numeric strings and formatted values (commas, trailing %). */
export function sortRowsBy<T>(
  rows: T[],
  sort: ExcelSortState,
  valueOf: (row: T, key: string) => string | number | null | undefined,
): T[] {
  if (!sort) return rows;
  const copy = [...rows];
  copy.sort((first, second) => {
    const firstValue = valueOf(first, sort.key);
    const secondValue = valueOf(second, sort.key);
    const firstNumber = numericValue(firstValue);
    const secondNumber = numericValue(secondValue);
    const comparison =
      firstNumber !== null && secondNumber !== null
        ? firstNumber - secondNumber
        : String(firstValue ?? "").localeCompare(String(secondValue ?? ""), undefined, {
            numeric: true,
            sensitivity: "base",
          });
    return sort.direction === "asc" ? comparison : -comparison;
  });
  return copy;
}

function numericValue(value: string | number | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value ?? "").trim().replace(/,/g, "").replace(/%$/, "");
  if (!text || text === "—") return null;
  return Number.isFinite(Number(text)) ? Number(text) : null;
}

type ExcelColumnFilterProps = {
  label: string;
  /** Optional rich heading markup for grouped worksheet headers. The label
   *  still names the column for sorting, filtering and accessibility. */
  display?: ReactNode;
  values: Array<string | number | null | undefined>;
  value: string;
  onChange: (value: string) => void;
  onSort?: (direction: ExcelSortDirection) => void;
  numeric?: boolean;
};

export function ExcelColumnFilter({
  label,
  display,
  values,
  value,
  onChange,
  onSort,
  numeric,
}: ExcelColumnFilterProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const options = useMemo(
    () =>
      Array.from(new Set(values.map((item) => String(item ?? "").trim()))).sort((first, second) =>
        first.localeCompare(second, undefined, { numeric: true, sensitivity: "base" }),
      ),
    [values],
  );

  const numericColumn =
    numeric ??
    (values.length > 0 &&
      values.every(
        (item) =>
          typeof item === "number" ||
          (item !== null && item !== undefined && String(item).trim() !== "" && Number.isFinite(Number(item))),
      ));

  const visibleOptions = options.filter((option) =>
    option.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selectedVisible = visibleOptions.filter((option) => pending.has(option)).length;
  const allSelected = visibleOptions.length > 0 && selectedVisible === visibleOptions.length;
  const someSelected = selectedVisible > 0 && !allSelected;

  function openMenu() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 280;
    const estimatedHeight = 452;
    const left = Math.max(8, Math.min(rect.right - width + 14, window.innerWidth - width - 8));
    let top = rect.bottom + 2;
    if (top + estimatedHeight > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - estimatedHeight - 8);
    }
    setPosition({ top, left });
    setSearch("");
    setPending(
      new Set(value === EXCEL_FILTER_NONE ? [] : value ? decodeExcelFilter(value) : options),
    );
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (buttonRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function toggleValue(option: string) {
    setPending((current) => {
      const next = new Set(current);
      if (next.has(option)) next.delete(option);
      else next.add(option);
      return next;
    });
  }

  function toggleAll() {
    setPending((current) => {
      const next = new Set(current);
      if (visibleOptions.every((option) => next.has(option))) {
        visibleOptions.forEach((option) => next.delete(option));
      } else {
        visibleOptions.forEach((option) => next.add(option));
      }
      return next;
    });
  }

  function apply() {
    const selected = options.filter((option) => pending.has(option));
    if (selected.length === options.length) onChange("");
    else if (!selected.length) onChange(EXCEL_FILTER_NONE);
    else onChange(encodeExcelFilter(selected));
    setOpen(false);
  }

  return (
    <span className="excel-column-heading">
      <span className="excel-column-title" title={label}>
        {display ?? label}
      </span>
      <span className={`excel-filter-control${value ? " active" : ""}`}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={`Filter ${label}`}
          title={`Filter ${label}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={(event) => {
            event.stopPropagation();
            if (open) setOpen(false);
            else openMenu();
          }}
        >
          <span aria-hidden="true">▼</span>
        </button>
        {open &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              ref={menuRef}
              className="excel-filter-menu"
              style={{ top: position.top, left: position.left }}
              role="dialog"
              aria-label={`${label} filter`}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="excel-filter-sort"
                onClick={() => {
                  onSort?.("asc");
                  setOpen(false);
                }}
              >
                <span className="excel-filter-sort-icon" aria-hidden="true">
                  <span>A</span>
                  <span>Z</span>
                  <span className="excel-filter-sort-caret">↓</span>
                </span>
                <span>Sort {numericColumn ? "Smallest to Largest" : "A to Z"}</span>
              </button>
              <button
                type="button"
                className="excel-filter-sort"
                onClick={() => {
                  onSort?.("desc");
                  setOpen(false);
                }}
              >
                <span className="excel-filter-sort-icon" aria-hidden="true">
                  <span>Z</span>
                  <span>A</span>
                  <span className="excel-filter-sort-caret">↑</span>
                </span>
                <span>Sort {numericColumn ? "Largest to Smallest" : "Z to A"}</span>
              </button>
              <div className="excel-filter-divider" />
              <button type="button" className="excel-filter-sort excel-filter-muted" disabled>
                <span className="excel-filter-glyph" aria-hidden="true">▦</span>
                <span>Sort by Color</span>
                <span className="excel-filter-chevron" aria-hidden="true">›</span>
              </button>
              <button type="button" className="excel-filter-sort excel-filter-muted" disabled>
                <span className="excel-filter-glyph" aria-hidden="true">▤</span>
                <span>Sheet View</span>
                <span className="excel-filter-chevron" aria-hidden="true">›</span>
              </button>
              <button
                type="button"
                className={`excel-filter-sort excel-filter-clear${value ? "" : " excel-filter-muted"}`}
                disabled={!value}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                <span className="excel-filter-glyph" aria-hidden="true">▽</span>
                <span className="excel-filter-clear-label">Clear Filter From &quot;{label}&quot;</span>
              </button>
              <button type="button" className="excel-filter-sort excel-filter-muted" disabled>
                <span className="excel-filter-glyph" aria-hidden="true">▽</span>
                <span>Filter by Color</span>
                <span className="excel-filter-chevron" aria-hidden="true">›</span>
              </button>
              <div className="excel-filter-divider" />
              <button type="button" className="excel-filter-sort" onClick={() => searchRef.current?.focus()}>
                <span className="excel-filter-glyph" aria-hidden="true">▽</span>
                <span>{numericColumn ? "Number Filters" : "Text Filters"}</span>
                <span className="excel-filter-chevron" aria-hidden="true">›</span>
              </button>
              <input
                ref={searchRef}
                autoFocus
                className="excel-filter-search"
                aria-label={`Search ${label} values`}
                placeholder="Search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div className="excel-filter-values">
                <button type="button" role="checkbox" aria-checked={allSelected} className="excel-filter-select-all" onClick={toggleAll}>
                  <span className="excel-filter-checkbox" aria-hidden="true">
                    {allSelected ? "✓" : someSelected ? "–" : ""}
                  </span>
                  <span>(Select All)</span>
                </button>
                {visibleOptions.map((option) => (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={pending.has(option)}
                    className="excel-filter-value"
                    key={option}
                    onClick={() => toggleValue(option)}
                  >
                    <span className="excel-filter-checkbox" aria-hidden="true">
                      {pending.has(option) ? "✓" : ""}
                    </span>
                    <span className="excel-filter-value-label" title={option || "(Blanks)"}>
                      {option || "(Blanks)"}
                    </span>
                  </button>
                ))}
              </div>
              <div className="excel-filter-actions">
                <button type="button" className="excel-filter-ok" onClick={apply}>
                  OK
                </button>
                <button type="button" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
            </div>,
            document.querySelector(".app-layout") ?? document.body,
          )}
      </span>
    </span>
  );
}
