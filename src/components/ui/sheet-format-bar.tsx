"use client";

import { WrapTextIcon } from "lucide-react";
import { useCellFormat, type NumberStyle } from "@/lib/cell-format";

/**
 * Excel-style "Number" group for a worksheet toolbar: wrap text, number
 * representation and decimal places. It is shared by every module so the
 * controls look and behave the same everywhere.
 */
export function SheetFormatBar({ compact = false }: { compact?: boolean }) {
  const { format, setFormat } = useCellFormat();

  return (
    <div className={`sheet-format-bar${compact ? " compact" : ""}`} role="group" aria-label="Number and text formatting">
      <button
        type="button"
        className={`sheet-format-button${format.wrap ? " active" : ""}`}
        aria-pressed={format.wrap}
        title="Wrap text so long headings and values stay readable"
        onClick={() => setFormat({ wrap: !format.wrap })}
      >
        <WrapTextIcon aria-hidden="true" />
        <span>Wrap text</span>
      </button>

      <span className="sheet-format-divider" aria-hidden="true" />

      <label className="sheet-format-field" title="Number representation">
        <span className="sheet-format-label">Format</span>
        <select
          value={format.style}
          onChange={(event) => setFormat({ style: event.target.value as NumberStyle })}
          aria-label="Number representation"
        >
          <option value="general">General</option>
          <option value="number">Number</option>
          <option value="scientific">Scientific</option>
          <option value="custom">Custom…</option>
        </select>
      </label>

      <div className="sheet-decimals" title={`${format.decimals} decimal places`}>
        <button
          type="button"
          className="sheet-decimal-button"
          aria-label="Decrease decimal places"
          title="Decrease decimal places"
          onClick={() => setFormat({ decimals: format.decimals - 1 })}
        >
          <span aria-hidden="true">.0</span>
          <small aria-hidden="true">←</small>
        </button>
        <span className="sheet-decimal-value" aria-live="polite">{format.decimals}</span>
        <button
          type="button"
          className="sheet-decimal-button"
          aria-label="Increase decimal places"
          title="Increase decimal places"
          onClick={() => setFormat({ decimals: format.decimals + 1 })}
        >
          <small aria-hidden="true">→</small>
          <span aria-hidden="true">.00</span>
        </button>
      </div>

      {format.style === "custom" && (
        <label className="sheet-format-field sheet-format-pattern" title="Custom number pattern">
          <span className="sheet-format-label">Pattern</span>
          <input
            value={format.custom}
            onChange={(event) => setFormat({ custom: event.target.value })}
            placeholder="#,##0.0000"
            aria-label="Custom number pattern"
            spellCheck={false}
          />
        </label>
      )}
    </div>
  );
}
