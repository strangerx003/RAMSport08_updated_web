"use client";

type ExcelColumnFilterProps = {
  label: string;
  values: Array<string | number | null | undefined>;
  value: string;
  onChange: (value: string) => void;
};

/** A compact, native select in the column heading. Filters the displayed rows. */
export function ExcelColumnFilter({ label, values, value, onChange }: ExcelColumnFilterProps) {
  const options = Array.from(new Set([...values.map(item => String(item ?? "").trim()), value].filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  return <span className="excel-column-heading">
    <span>{label}</span>
    <span className={`excel-filter-control${value ? " active" : ""}`}>
      <select aria-label={`Filter ${label}`} title={`Filter ${label}`} value={value} onChange={event => onChange(event.target.value)} onClick={event => event.stopPropagation()}>
        <option value="">All</option>
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
      <span aria-hidden="true">▾</span>
    </span>
  </span>;
}
