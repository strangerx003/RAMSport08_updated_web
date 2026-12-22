"use client";

import { useRef, useState } from "react";
import {
  formatRate,
  RATE_DECIMALS,
  type RateDisplayMode,
  type RateKind,
} from "@/lib/rate-format";

/**
 * Per-table failure-rate display mode. λ tables start in scientific notation
 * and can toggle to a normal 0.000 number; FPMH tables are fixed to normal
 * numbers; mixed λ/FPMH tables expose a disabled, blurred toolbar control.
 */
export function useRateDisplay(kind: RateKind) {
  const [mode, setMode] = useState<RateDisplayMode>("scientific");
  const canToggle = kind === "lambda";
  const isMixed = kind === "mixed";

  function toggle() {
    if (!canToggle) return;
    setMode((current) => (current === "scientific" ? "number" : "scientific"));
  }

  return {
    kind,
    canToggle,
    isMixed,
    /** Effective λ display mode (mixed tables keep the scientific default). */
    lambdaMode: mode,
    /** FPMH values always use the fixed normal-number representation. */
    fpmhMode: "number" as RateDisplayMode,
    /** Mode for the primary rate column of this table. */
    mode: kind === "fpmh" ? ("number" as RateDisplayMode) : mode,
    toggle,
  };
}

type RateFormatToggleProps = {
  kind: RateKind;
  mode: RateDisplayMode;
  onToggle?: () => void;
  className?: string;
};

export function RateFormatToggle({ kind, mode, onToggle, className }: RateFormatToggleProps) {
  if (kind === "fpmh") return null;
  const mixed = kind === "mixed";
  const scientific = mode === "scientific";

  return (
    <button
      type="button"
      className={`rate-format-toggle${mixed ? " is-disabled" : ""}${className ? ` ${className}` : ""}`}
      disabled={mixed}
      aria-disabled={mixed || undefined}
      tabIndex={mixed ? -1 : undefined}
      aria-pressed={mixed ? undefined : !scientific}
      data-rate-kind={kind}
      data-rate-mode={mixed ? "mixed" : mode}
      aria-label={
        mixed
          ? "Failure rate display conversion unavailable for mixed λ and FPMH tables"
          : scientific
            ? "Failure rate display is scientific notation. Switch to normal number"
            : "Failure rate display is normal number. Switch to scientific notation"
      }
      title={
        mixed
          ? "Unavailable: this table contains both λ and FPMH values. λ stays scientific and FPMH stays a normal number."
          : scientific
            ? "Failure rate: scientific notation. Click to show normal numbers (0.000)."
            : "Failure rate: normal number (0.000). Click to show scientific notation."
      }
      onClick={mixed ? undefined : (event) => { event.stopPropagation(); onToggle?.(); }}
    >
      <span className="rate-format-toggle-icon" aria-hidden="true">{mixed ? "1.23E-05 / 0.000" : scientific ? "1.23E-05" : "0.000"}</span>
      <span className="rate-format-toggle-label" aria-hidden="true">{mixed ? "Scientific / Number" : scientific ? "Scientific" : "Number"}</span>
    </button>
  );
}

type RateInputProps = {
  value: number;
  mode: RateDisplayMode;
  onCommit: (next: number) => void;
  ariaLabel: string;
  min?: number;
  decimals?: number;
  /** Show an empty cell at rest (blank worksheet rows) while still editable. */
  empty?: boolean;
  className?: string;
  title?: string;
};

/**
 * Editable rate cell: shows the formatted scientific/normal value at rest and
 * lets the analyst type a plain number while editing, committing on blur or
 * Enter and restoring on Escape.
 */
export function RateInput({
  value,
  mode,
  onCommit,
  ariaLabel,
  min = 0,
  decimals = RATE_DECIMALS,
  empty = false,
  className,
  title,
}: RateInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelEdit = useRef(false);
  const initialDraft = useRef<string | null>(null);
  const display = draft ?? (empty ? "" : formatRate(value, mode, decimals));

  function editableText() {
    return Number.isFinite(value) && value !== 0 ? String(Number(value.toPrecision(12))) : "";
  }

  function commitDraft() {
    if (cancelEdit.current) {
      cancelEdit.current = false;
      setDraft(null);
      return;
    }
    if (draft === null) return;
    setDraft(null);
    if (draft === initialDraft.current) return;
    const text = draft.replace(/,/g, "").trim();
    if (!text) return;
    const parsed = Number(text);
    if (Number.isFinite(parsed)) onCommit(Math.max(min, parsed));
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      className={`rate-value-input${className ? ` ${className}` : ""}`}
      value={display}
      title={title ?? display}
      aria-label={ariaLabel}
      onFocus={(event) => {
        cancelEdit.current = false;
        const text = editableText();
        initialDraft.current = text;
        setDraft(text);
        const input = event.currentTarget;
        window.requestAnimationFrame(() => { if (document.activeElement === input) input.select(); });
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commitDraft}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === "Escape") {
          cancelEdit.current = true;
          setDraft(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
}
