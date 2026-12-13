"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "cn";

export interface TableFilterOption {
  label: string;
  value: string;
}

export interface TableFilterSelect {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: TableFilterOption[];
}

export interface TableFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  selects?: TableFilterSelect[];
  totalCount?: number;
  filteredCount?: number;
  onReset?: () => void;
  rightSlot?: React.ReactNode;
  className?: string;
}

export function TableFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Filter rows...",
  selects = [],
  totalCount,
  filteredCount,
  onReset,
  rightSlot,
  className,
}: TableFilterBarProps) {
  const hasActiveFilters =
    search.trim().length > 0 ||
    selects.some((s) => s.value !== "" && s.value !== "all");

  const handleReset = () => {
    onSearchChange("");
    selects.forEach((s) => {
      const defaultOpt = s.options.find((o) => o.value === "all" || o.value === "");
      s.onChange(defaultOpt ? defaultOpt.value : "");
    });
    onReset?.();
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-8 w-56 rounded-md border border-[var(--line)] bg-[var(--soft)] pl-8 pr-7 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--cyan)] focus:bg-[var(--panel)] focus:outline-none sm:w-64"
          />
          {search.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 rounded p-0.5 text-[var(--muted)] hover:text-[var(--ink)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {selects.map((sel) => (
          <label key={sel.id} className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <span className="hidden font-medium sm:inline">{sel.label}:</span>
            <select
              value={sel.value}
              onChange={(e) => sel.onChange(e.target.value)}
              aria-label={sel.label}
              className="h-8 rounded-md border border-[var(--line)] bg-[var(--soft)] px-2.5 text-xs text-[var(--ink)] focus:border-[var(--cyan)] focus:bg-[var(--panel)] focus:outline-none"
            >
              {sel.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        ))}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--line)] bg-transparent px-2.5 text-xs font-medium text-[var(--muted)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
          >
            <X className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        {typeof totalCount === "number" && typeof filteredCount === "number" && (
          <span className="text-xs tabular-nums text-[var(--muted)]">
            {filteredCount === totalCount
              ? `${totalCount} ${totalCount === 1 ? "row" : "rows"}`
              : `${filteredCount} of ${totalCount} rows`}
          </span>
        )}
        {rightSlot}
      </div>
    </div>
  );
}
