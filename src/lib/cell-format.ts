"use client";

import { useSyncExternalStore } from "react";

/**
 * Worksheet number formatting, modelled on the Excel "Number" group.
 *
 * A single app-wide setting keeps every module consistent: the analyst picks a
 * representation once (General, Number, Scientific or a custom pattern) and the
 * decimal places, and every sheet renders its numbers the same way.
 */

export type NumberStyle = "general" | "number" | "scientific" | "custom";

export type CellFormat = {
  style: NumberStyle;
  decimals: number;
  /** Excel-style pattern used when `style === "custom"`. */
  custom: string;
  wrap: boolean;
};

export const CELL_FORMAT_KEY = "ramsport-cell-format";

export const DEFAULT_CELL_FORMAT: CellFormat = {
  style: "number",
  decimals: 4,
  custom: "#,##0.0000",
  wrap: true,
};

const MIN_DECIMALS = 0;
const MAX_DECIMALS = 8;

export function clampDecimals(value: number) {
  if (!Number.isFinite(value)) return DEFAULT_CELL_FORMAT.decimals;
  return Math.min(MAX_DECIMALS, Math.max(MIN_DECIMALS, Math.round(value)));
}

/** 1.2e-5 → "1.2000E-05" — the engineering notation used in the handbooks. */
export function toScientific(value: number, decimals: number) {
  if (!Number.isFinite(value)) return "—";
  const text = value.toExponential(clampDecimals(decimals));
  const [mantissa, exponent] = text.split("e");
  const sign = exponent.startsWith("-") ? "-" : "+";
  const digits = exponent.replace(/^[+-]/, "").padStart(2, "0");
  return `${mantissa}E${sign}${digits}`;
}

function toPlainNumber(value: number, decimals: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: clampDecimals(decimals),
    maximumFractionDigits: clampDecimals(decimals),
  });
}

/** General keeps the shortest readable form and falls back to scientific for
 *  very small or very large magnitudes, exactly like a spreadsheet cell. */
function toGeneral(value: number, decimals: number) {
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude < 1e-4 || magnitude >= 1e12) return toScientific(value, Math.max(2, Math.min(clampDecimals(decimals), 6)));
  return String(Number(value.toPrecision(12)));
}

/** Minimal custom-pattern support: "#,##0.0000", "0.00E+00", "0.0". */
export function toCustomPattern(value: number, pattern: string) {
  const source = pattern.trim() || DEFAULT_CELL_FORMAT.custom;
  if (/e/i.test(source)) {
    const mantissa = source.split(/e/i)[0] ?? "0";
    const decimals = (mantissa.split(".")[1] ?? "").replace(/[^0#]/g, "").length;
    return toScientific(value, decimals);
  }
  const decimals = (source.split(".")[1] ?? "").replace(/[^0#]/g, "").length;
  const grouped = source.includes(",");
  if (grouped) return toPlainNumber(value, decimals);
  return Number.isFinite(value) ? value.toFixed(decimals) : "—";
}

export function formatNumberValue(
  value: number | string | null | undefined,
  format: CellFormat,
  override?: { style?: NumberStyle; decimals?: number },
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /%$/.test(value.trim())) return value;
  const numeric = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  if (!Number.isFinite(numeric)) return String(value);
  const style = override?.style ?? format.style;
  const decimals = clampDecimals(override?.decimals ?? format.decimals);
  if (style === "scientific") return toScientific(numeric, decimals);
  if (style === "custom") return toCustomPattern(numeric, format.custom);
  if (style === "number") return toPlainNumber(numeric, decimals);
  return toGeneral(numeric, decimals);
}

/** Failure rates are always shown in engineering notation unless the analyst
 *  explicitly asks for another style. */
export function rateStyle(format: CellFormat): NumberStyle {
  // Failure-rate fields span several orders of magnitude. Keep them in
  // engineering notation even when the worksheet's ordinary numbers are set
  // to Number; only an explicit Custom pattern may override that convention.
  return format.style === "custom" ? "custom" : "scientific";
}

/* -------------------------------------------------------------------------
   Shared store — one setting for every module and every sheet.
   ------------------------------------------------------------------------- */

let current: CellFormat = DEFAULT_CELL_FORMAT;
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const encoded = window.document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${CELL_FORMAT_KEY}=`))
      ?.slice(CELL_FORMAT_KEY.length + 1);
    const raw = encoded ? decodeURIComponent(encoded) : null;
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<CellFormat>;
    current = {
      style: parsed.style === "general" || parsed.style === "number" || parsed.style === "scientific" || parsed.style === "custom" ? parsed.style : DEFAULT_CELL_FORMAT.style,
      decimals: clampDecimals(Number(parsed.decimals ?? DEFAULT_CELL_FORMAT.decimals)),
      custom: typeof parsed.custom === "string" && parsed.custom ? parsed.custom : DEFAULT_CELL_FORMAT.custom,
      wrap: typeof parsed.wrap === "boolean" ? parsed.wrap : DEFAULT_CELL_FORMAT.wrap,
    };
  } catch {
    /* storage disabled — the defaults are already in place */
  }
}

function snapshot() {
  hydrate();
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === CELL_FORMAT_KEY) {
      hydrated = false;
      listener();
    }
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

export function setCellFormat(patch: Partial<CellFormat>) {
  const next: CellFormat = {
    ...snapshot(),
    ...patch,
    decimals: patch.decimals === undefined ? current.decimals : clampDecimals(patch.decimals),
  };
  current = next;
  if (typeof window !== "undefined") {
    try {
      const encoded = encodeURIComponent(JSON.stringify(next));
      window.document.cookie = `${CELL_FORMAT_KEY}=${encoded}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch {
      /* storage disabled */
    }
  }
  listeners.forEach((listener) => listener());
}

export function useCellFormat() {
  const format = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_CELL_FORMAT);
  return { format, setFormat: setCellFormat };
}
