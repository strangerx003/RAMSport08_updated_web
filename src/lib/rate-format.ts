/**
 * Failure-rate display rules shared by every RAMSport worksheet.
 *
 * A pure failure rate (λ, failures/hour) defaults to scientific notation and
 * can be toggled to a fixed normal number. FPMH values stay in normal-number
 * form. Modules that mix λ and FPMH cannot offer that conversion, so their
 * toolbar control is rendered disabled.
 */

export type RateDisplayMode = "scientific" | "number";
export type RateKind = "lambda" | "fpmh" | "mixed";

/** Normal-number rate cells use three decimal places (0.000). */
export const RATE_DECIMALS = 3;

export function clampRateDecimals(value: number) {
  if (!Number.isFinite(value)) return RATE_DECIMALS;
  return Math.min(6, Math.max(0, Math.round(value)));
}

/** 1.2e-5 → "1.200E-05" — the engineering notation used in the handbooks. */
export function toScientificRate(value: number, decimals = RATE_DECIMALS) {
  if (!Number.isFinite(value)) return "—";
  const numeric = value === 0 ? 0 : value;
  const text = numeric.toExponential(clampRateDecimals(decimals));
  const [mantissa, exponent] = text.split("e");
  const sign = exponent.startsWith("-") ? "-" : "+";
  const digits = exponent.replace(/^[+-]/, "").padStart(2, "0");
  return `${mantissa}E${sign}${digits}`;
}

/** Render a failure rate in scientific notation or as a fixed 0.000 number. */
export function formatRate(value: number, mode: RateDisplayMode, decimals = RATE_DECIMALS) {
  if (!Number.isFinite(value)) return "—";
  if (mode === "scientific") return toScientificRate(value, decimals);
  const places = clampRateDecimals(decimals);
  return (value === 0 ? 0 : value).toLocaleString("en-US", {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  });
}

/** λ uses scientific by default; FPMH always uses normal numbers. */
export function rateModeFor(kind: RateKind, lambdaMode: RateDisplayMode, unit?: "lambda" | "fpmh"): RateDisplayMode {
  if (kind === "fpmh") return "number";
  if (unit === "fpmh") return "number";
  if (kind === "lambda" || kind === "mixed") return lambdaMode;
  return lambdaMode;
}
