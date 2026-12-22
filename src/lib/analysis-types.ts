/**
 * Copyright (c) 2026 RAMSport. All rights reserved.
 * Client-safe analysis document/result types and display-only helpers.
 *
 * The proprietary calculation engines stay server-side under src/engine and
 * are reached through authenticated /api/calculate/* and /api/bootstrap/*
 * endpoints. This module only describes the data that crosses that boundary.
 */

import { formatRate } from "@/lib/rate-format";

/* -------------------------------------------------------------------------- */
/* Weibull                                                                     */
/* -------------------------------------------------------------------------- */

export type WeibullMethod = "mrr" | "mle" | "weibayes";
export type WeibullRegression = "x-on-y" | "y-on-x";

export type WeibullDataPoint = {
  id: string;
  time: number;
  quantity: number;
  suspended: boolean;
};

export type WeibullOptions = {
  method: WeibullMethod;
  regression: WeibullRegression;
  threeParameter: boolean;
  assumedBeta: number;
  confidence: number;
};

export type WeibullRankPoint = {
  order: number;
  time: number;
  adjustedRank: number;
  medianRank: number;
};

export type WeibullPlotPoint = {
  order: number;
  time: number;
  medianRank: number;
  fittedRank: number;
  lowerTime: number | null;
  upperTime: number | null;
  suspended: boolean;
};

export type WeibullBLife = { p: number; label: string; value: number };

export type WeibullReliabilityPoint = {
  time: number;
  reliability: number;
  hazard: number;
  cumulativeHazard: number;
};

export type WeibullRegime = "infant" | "random" | "wearout";

export type WeibullAnalysis = {
  ok: boolean;
  error?: string;
  method: WeibullMethod;
  regression: WeibullRegression;
  beta: number;
  eta: number;
  t0: number;
  r2: number;
  n: number;
  r: number;
  suspended: number;
  mttf: number;
  bLives: WeibullBLife[];
  plotPoints: WeibullPlotPoint[];
  rankPoints: WeibullRankPoint[];
  line: { slope: number; intercept: number };
  betaCi: [number, number] | null;
  etaCi: [number, number] | null;
  betaCiIncludesOne: boolean;
  reliability: WeibullReliabilityPoint[];
  warnings: string[];
  regime: WeibullRegime;
  regimeLabel: string;
  regimeDescription: string;
  effectiveFailures: number;
};

export type WeibullMaterial = {
  key: string;
  material: string;
  beta: number;
  eta: number;
  failureMode: string;
  lifeRange: string;
  reason: string;
};

export type WeibullLru = {
  id: string;
  component: string;
  materialKey: string;
  eta: number;
  beta: number;
  replaceAt: number;
};

export type WeibullMaterialLife = {
  lambda: number;
  fpmh: number;
  reliability: number;
  mtbfYears: number;
  reliabilityAtReplace: number;
};

export type WeibullMaterialLifeRow = {
  id: string;
  materialKey: string;
  library: WeibullMaterial | null;
  life: WeibullMaterialLife;
};

export type WeibullBootstrap = {
  defaults: WeibullOptions;
  examples: {
    annexB: WeibullDataPoint[];
    annexE: WeibullDataPoint[];
    weibayes: WeibullDataPoint[];
  };
  materialLibrary: WeibullMaterial[];
  materialExample: WeibullLru[];
};

/* -------------------------------------------------------------------------- */
/* MIL-HDBK-217F                                                               */
/* -------------------------------------------------------------------------- */

export type Mil217fMethod = "stress" | "count";
export type Mil217fValues = Record<string, string | number>;

export type Mil217fFactorOption = { value: string; label: string };

export type Mil217fFactorDef = {
  key: string;
  label: string;
  kind: "select" | "number";
  default: string | number;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  scale?: number;
  hint?: string;
  options?: Mil217fFactorOption[];
};

export type Mil217fModelDef = {
  id: string;
  category: string;
  name: string;
  section: string;
  equation: string;
  description: string;
  defaultInputs: Mil217fValues;
  factors: Mil217fFactorDef[];
};

export type Mil217fPart = {
  id: string;
  assetId?: string;
  reference: string;
  description: string;
  modelId: string;
  quantity: number;
  inputs: Mil217fValues;
};

export type Mil217fOptions = {
  method: Mil217fMethod;
  environment: string;
  ambient: number;
  temperatureRise: number;
  missionTime: number;
};

export type Mil217fFactorResult = {
  key: string;
  label: string;
  raw: string | number;
  effective: number;
  unit?: string;
};

export type Mil217fPartResult = {
  part: Mil217fPart;
  model: Mil217fModelDef;
  temperature: number;
  piT: number;
  lambdaB: number;
  lambdaP: number;
  quantity: number;
  contribution: number;
  factors: Mil217fFactorResult[];
};

export type Mil217fAnalysis = {
  method: Mil217fMethod;
  results: Mil217fPartResult[];
  totalRate: number;
  totalFits: number;
  mtbf: number;
  categories: { category: string; rate: number; count: number }[];
  warnings: string[];
};

export type Mil217fBootstrap = {
  environments: { value: string; label: string }[];
  methods: { value: Mil217fMethod; label: string; hint: string }[];
  models: Mil217fModelDef[];
  defaultOptions: Mil217fOptions;
};

/* -------------------------------------------------------------------------- */
/* FMECA / EN 50126                                                            */
/* -------------------------------------------------------------------------- */

export type FmecaMode = "fmea" | "fmeca";

export type En50126Frequency =
  | "frequent"
  | "probable"
  | "occasional"
  | "remote"
  | "improbable"
  | "highly-improbable";

export type En50126Severity = "S1" | "S2" | "S3" | "S4" | "S5";
export type En50126RiskLevel = "intolerable" | "undesirable" | "tolerable" | "negligible";

export type FmecaSeverity = En50126Severity;
export type FmecaFrequency = En50126Frequency;

export type En50126FrequencyDef = {
  value: En50126Frequency;
  label: string;
  short: string;
  description: string;
  range: string;
  min: number;
  max: number | null;
};

export type En50126SeverityDef = {
  value: En50126Severity;
  label: string;
  short: string;
  description: string;
};

export type En50126RiskLevelDef = {
  value: En50126RiskLevel;
  label: string;
  description: string;
  rank: number;
};

export type FmecaModeRecord = {
  id: string;
  failureId: string;
  failureMode: string;
  cause: string;
  missionPhase: string;
  localEffect: string;
  nextEffect: string;
  endEffect: string;
  detection: string;
  compensating: string;
  maintenance: string;
  correctiveAction: string;
  serviceCategory: string;
  severity: FmecaSeverity;
  remarks: string;
  probability: FmecaFrequency;
  severityAfterMitigation: FmecaSeverity;
  frequencyAfterMitigation: FmecaFrequency;
  beta: number;
  alpha: number;
  lambdaP: number;
  time: number;
};

export type FmecaItemRecord = {
  id: string;
  assetId?: string;
  subsystem: string;
  reference: string;
  item: string;
  quantity?: number;
  function: string;
  modes: FmecaModeRecord[];
};

export type FmecaOptions = { mode: FmecaMode; missionTime: number };

export type FmecaModeResult = FmecaModeRecord & {
  cm: number;
  riskLevel: En50126RiskLevel;
  riskLevelAfterMitigation: En50126RiskLevel;
};

export type FmecaItemResult = {
  item: FmecaItemRecord;
  modes: FmecaModeResult[];
  cr: Record<FmecaSeverity, number>;
  totalCr: number;
  worstSeverity: FmecaSeverity;
  worstRisk: En50126RiskLevel;
  alphaSum: number;
  critical: boolean;
};

export type FmecaAnalysis = {
  mode: FmecaMode;
  items: FmecaItemResult[];
  matrix: Record<FmecaSeverity, Record<FmecaFrequency, number>>;
  riskCounts: Record<En50126RiskLevel, number>;
  worstRisk: En50126RiskLevel | null;
  totalCr: number;
  criticalItems: {
    item: string;
    mode: string;
    severity: FmecaSeverity;
    frequency: FmecaFrequency;
    riskLevel: En50126RiskLevel;
    cr: number;
  }[];
  warnings: string[];
};

export type FmecaBootstrap = {
  severities: En50126SeverityDef[];
  frequencies: En50126FrequencyDef[];
  riskLevels: En50126RiskLevelDef[];
  riskMatrix: Record<En50126Severity, Record<En50126Frequency, En50126RiskLevel>>;
  defaultMissionTime: number;
  defaultMode: { severity: En50126Severity; probability: En50126Frequency };
};

/* -------------------------------------------------------------------------- */
/* LCC                                                                         */
/* -------------------------------------------------------------------------- */

export type LccMode = "pm" | "cm";
export type LccPeriodKey = "day" | "month" | "months6" | "year" | "years5" | "years10" | "years20" | "years35" | "custom";

export type LccPeriodDef = { key: LccPeriodKey; label: string; years: number };

export type LccInputs = {
  currency: string;
  discountRate: number;
  operatingHoursPerYear: number;
  horizonYears: number;
  customHorizonYears: number;
  includeAcquisition: boolean;
  includeDisposal: boolean;
  overheadRate: number;
  residualRiskPerYear: number;
  defaultDowntimeCostPerHour: number;
};

export type LccRegisterAsset = {
  id: string;
  tag: string;
  description: string;
  system: string;
  qty: number;
  lambda: number;
  mttr: number;
  criticality: string;
};

export type LccAssetBase = {
  id: string;
  assetId?: string;
  tag: string;
  description: string;
  system: string;
  qty: number;
  unitAcquisitionCost: number;
  installationCost: number;
  disposalCost: number;
  lambda: number;
  mttr: number;
  criticality: string;
  supportCostPerYear: number;
};

export type LccPmWorksheet = {
  stepNumber: string;
  maintenanceLevel: string;
  standardTool: string;
  specialTool: string;
  maintainer: string;
  note: string;
};

export type LccPmTask = {
  id: string;
  name: string;
  frequencyPerYear: number;
  labourHours: number;
  labourRate: number;
  materialCost: number;
  downtimeHours: number;
  downtimeCostPerHour: number;
  supportCost: number;
  active: boolean;
  worksheet?: LccPmWorksheet;
};

export type LccPmAsset = LccAssetBase & { pmTasks: LccPmTask[] };

export type LccCmProfile = {
  crewSize: number;
  labourRate: number;
  partsCostPerRepair: number;
  downtimeCostPerHour: number;
  logisticDelayHours: number;
  adminDelayHours: number;
  noFaultFoundRate: number;
  calloutCost: number;
  scrapRate: number;
  replacementCost: number;
};

export type LccCmWorksheet = {
  failureMode: string;
  dutyCyclePercent: number;
  maintenanceLevel: string;
  maintenanceTask: string;
  standardTool: string;
  specialTool: string;
  maintainer: string;
  note: string;
};

export type LccCmAsset = LccAssetBase & { cm: LccCmProfile; worksheet?: LccCmWorksheet };

export type LccPmDocument = {
  formulaVersion: "lcc-pm-iec60300-3-3-v1";
  inputs: LccInputs;
  assets: LccPmAsset[];
};

export type LccCmDocument = {
  formulaVersion: "lcc-cm-iec60300-3-3-v1";
  inputs: LccInputs;
  assets: LccCmAsset[];
};

export type LccDocument = LccPmDocument | LccCmDocument;

export type LccAssetResult = {
  id: string;
  tag: string;
  description: string;
  qty: number;
  acquisition: number;
  disposal: number;
  annualLabour: number;
  annualMaterial: number;
  annualSupport: number;
  annualDowntime: number;
  annualOverhead: number;
  annualRecurring: number;
  annualEvents: number;
  failuresPerYear: number;
  mtbfHours: number | null;
  availability: number | null;
  operationalAvailability: number | null;
  selectedNpv: number;
  selectedUndiscounted: number;
  costPerOperatingHour: number;
};

export type LccPeriodResult = {
  key: LccPeriodKey;
  label: string;
  years: number;
  undiscounted: number;
  npv: number;
  eac: number;
  costPerOperatingHour: number;
};

export type LccCategoryTotal = { key: string; label: string; amount: number; share: number };
export type LccStageTotal = { key: string; label: string; amount: number; share: number };
export type LccSensitivityRow = { key: string; label: string; npv: number; delta: number; deltaPct: number };

export type LccResult = {
  ok: boolean;
  error?: string;
  warnings: string[];
  currency: string;
  mode: LccMode;
  assets: LccAssetResult[];
  totals: {
    acquisition: number;
    disposal: number;
    annualLabour: number;
    annualMaterial: number;
    annualSupport: number;
    annualDowntime: number;
    annualOverhead: number;
    annualResidualRisk: number;
    annualRecurring: number;
    annualEvents: number;
    failuresPerYear: number;
  };
  periods: LccPeriodResult[];
  selected: LccPeriodResult;
  categories: LccCategoryTotal[];
  stages: LccStageTotal[];
  sensitivity: LccSensitivityRow[];
};

export type LccBootstrap = {
  defaults: {
    inputs: LccInputs;
    pmTask: LccPmTask;
    cmProfile: LccCmProfile;
    pmAsset: LccPmAsset;
    cmAsset: LccCmAsset;
  };
  periods: LccPeriodDef[];
};

/* -------------------------------------------------------------------------- */
/* Spares                                                                      */
/* -------------------------------------------------------------------------- */

export type SparesInputs = {
  currency: string;
  discountRate: number;
  escalationRate: number;
  horizonYears: number;
  operatingHoursPerYear: number;
  defaultServiceLevel: number;
  defaultProtectionPeriodDays: number;
  downtimeCostPerHour: number;
};

export type SpareRegisterAsset = {
  id: string;
  tag: string;
  description: string;
  system: string;
  qty: number;
  lambda: number;
  mttr: number;
  criticality: string;
};

export type SpareItem = {
  id: string;
  assetId?: string;
  tag: string;
  description: string;
  system: string;
  criticality: string;
  qtyInstalled: number;
  lambda: number;
  mttr: number;
  repairable: boolean;
  leadTimeDays: number;
  repairTurnaroundDays: number;
  unitCost: number;
  holdingRate: number;
  serviceLevel: number;
  protectionPeriodDays: number;
  operatingHoursPerYear: number;
  obsolescenceYears: number;
  scrapRate: number;
  insurance: boolean;
};

export type SparesDocument = {
  formulaVersion: "spares-en50126-3-v1";
  inputs: SparesInputs;
  items: SpareItem[];
};

export type SpareItemResult = {
  id: string;
  tag: string;
  description: string;
  system: string;
  criticality: string;
  qtyInstalled: number;
  mtbfHours: number | null;
  annualFailures: number;
  exposureHours: number;
  demandDuringLeadTime: number;
  demandDuringProtection: number;
  pipelineStock: number;
  recommendedSpares: number;
  reorderPoint: number;
  targetServiceLevel: number;
  cycleServiceLevel: number;
  fillRate: number;
  expectedBackorders: number;
  stockoutRisk: number;
  expectedDowntimeHoursPerYear: number;
  operationalAvailability: number | null;
  initialCost: number;
  annualReplenishmentCost: number;
  annualHoldingCost: number;
  annualDowntimeCost: number;
  annualRecurring: number;
  lastTimeBuyQty: number;
  obsolescenceCost: number;
  lccNpv: number;
  lccUndiscounted: number;
  insuranceRecommended: boolean;
  warnings: string[];
};

export type SparesResult = {
  ok: boolean;
  error?: string;
  warnings: string[];
  currency: string;
  items: SpareItemResult[];
  totals: {
    recommendedSpares: number;
    pipelineStock: number;
    initialCost: number;
    annualReplenishmentCost: number;
    annualHoldingCost: number;
    annualDowntimeCost: number;
    annualRecurring: number;
    annualFailures: number;
    lccNpv: number;
    lccUndiscounted: number;
    weightedServiceLevel: number;
  };
  periods: LccPeriodResult[];
  selected: LccPeriodResult;
  criticality: { key: string; label: string; items: number; spares: number; npv: number }[];
};

export type SparesBootstrap = {
  defaults: {
    inputs: SparesInputs;
    spare: SpareItem;
  };
};

/* -------------------------------------------------------------------------- */
/* RBD / FTA                                                                   */
/* -------------------------------------------------------------------------- */

export type RbdAnalysis = {
  availability: number;
  unavailability: number;
  configuration: "Single block" | "Series" | "K-out-of-N" | "Open";
  paths: number;
  exact: boolean;
  note: string;
  formula: string;
  koon?: { k: number; n: number };
  failureRate: number;
  mtbf: number;
  mttr: number;
};

export type RbdComponentPayload = {
  id: number;
  x: number;
  availability: number;
  failureRate?: number;
  mttr?: number;
  n?: number;
  r?: number;
};

export type FtaGateType = "gate and" | "gate or" | "gate xor" | "gate not";

/* -------------------------------------------------------------------------- */
/* Display-only helpers                                                        */
/* -------------------------------------------------------------------------- */

export type ReliabilityInput = { lambda: number; mttr: number };

/** Elementary availability display value (A = 1 / (1 + lambda * MTTR)). */
export function componentAvailability({ lambda, mttr }: ReliabilityInput) {
  return lambda > 0 ? 1 / (1 + lambda * Math.max(0, mttr)) : 1;
}

export function componentAvailabilityPercent(input: ReliabilityInput) {
  return `${(componentAvailability(input) * 100).toFixed(5)}%`;
}

export function meanTimeBetweenFailures(lambda: number) {
  return lambda > 0 ? 1 / lambda : 0;
}

export function failuresInTime(lambda: number) {
  return Math.max(0, lambda) * 1e9;
}

export function newClientId(prefix: string): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const LEGACY_SEVERITY: Record<string, FmecaSeverity> = { I: "S1", II: "S2", III: "S3", IV: "S4" };
const LEGACY_FREQUENCY: Record<string, FmecaFrequency> = {
  A: "frequent",
  B: "probable",
  C: "occasional",
  D: "remote",
  E: "highly-improbable",
};

/** UI compatibility: accept current codes and translate legacy saved values. */
export function normalizeFmecaSeverity(value: string): FmecaSeverity {
  if (value === "S1" || value === "S2" || value === "S3" || value === "S4" || value === "S5") return value;
  return LEGACY_SEVERITY[value] ?? "S5";
}

export function normalizeFmecaFrequency(value: string): FmecaFrequency {
  if (value === "frequent" || value === "probable" || value === "occasional" || value === "remote" || value === "improbable" || value === "highly-improbable") return value;
  return LEGACY_FREQUENCY[value] ?? "highly-improbable";
}

/** True when a worksheet row contains no engineer-entered content. */
export function isBlankFmecaRow(mode: Partial<FmecaModeRecord>): boolean {
  const empty = (value: unknown) => typeof value !== "string" || !value.trim();
  return empty(mode.failureMode) &&
    empty(mode.cause) &&
    empty(mode.localEffect) &&
    empty(mode.nextEffect) &&
    empty(mode.endEffect) &&
    empty(mode.detection) &&
    empty(mode.compensating) &&
    empty(mode.maintenance) &&
    empty(mode.correctiveAction) &&
    empty(mode.serviceCategory) &&
    empty(mode.remarks) &&
    !(Number.isFinite(mode.lambdaP) && Number(mode.lambdaP) > 0) &&
    !(Number.isFinite(mode.alpha) && Number(mode.alpha) > 0) &&
    !(Number.isFinite(mode.beta) && Number(mode.beta) > 0) &&
    mode.severity === "S3" &&
    mode.probability === "remote" &&
    (mode.severityAfterMitigation === undefined || mode.severityAfterMitigation === "S3") &&
    (mode.frequencyAfterMitigation === undefined || mode.frequencyAfterMitigation === "remote");
}

/** Live worksheet row arithmetic for display; the authoritative analysis is server-side. */
export function fmecaRowRates(quantity: number, mode: Pick<FmecaModeRecord, "lambdaP" | "alpha">) {
  const qty = Number.isFinite(quantity) && quantity >= 0 ? quantity : 1;
  const componentRate = Number.isFinite(mode.lambdaP) && mode.lambdaP >= 0 ? mode.lambdaP : 0;
  const alpha = Number.isFinite(mode.alpha) ? Math.min(1, Math.max(0, mode.alpha)) : 0;
  const totalFailureRate = componentRate * qty;
  const failureModeRate = totalFailureRate * alpha;
  const mtbf = totalFailureRate > 0 ? 1e6 / totalFailureRate : null;
  return {
    quantity: qty,
    componentRate,
    totalFailureRate,
    mtbf,
    failureModePercent: alpha * 100,
    failureModeRate,
  };
}

export function fmecaRiskFromMatrix(
  severity: FmecaSeverity,
  frequency: FmecaFrequency,
  matrix: FmecaBootstrap["riskMatrix"] | null,
): En50126RiskLevel {
  return matrix?.[severity]?.[frequency] ?? "tolerable";
}

export function frequencyFromRate(ratePerHour: number): FmecaFrequency {
  if (!Number.isFinite(ratePerHour) || ratePerHour < 0) return "highly-improbable";
  if (ratePerHour >= 1e-3) return "frequent";
  if (ratePerHour >= 1e-4) return "probable";
  if (ratePerHour >= 1e-5) return "occasional";
  if (ratePerHour >= 1e-6) return "remote";
  if (ratePerHour >= 1e-7) return "improbable";
  return "highly-improbable";
}

export function formatMilRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "-";
  return formatRate(value, "scientific");
}

/** UI-only CDF value for drawing the fitted Weibull line. */
export function weibullCdfDisplay(time: number, beta: number, eta: number, t0 = 0): number {
  const shifted = time - t0;
  if (!Number.isFinite(shifted) || shifted <= 0 || !(eta > 0) || !(beta > 0)) return 0;
  return 1 - Math.exp(-Math.pow(shifted / eta, beta));
}

/** Best-effort map from a Data Register description to a handbook part family. */
export function guessMilModelId(description: string, system = ""): string {
  const text = `${description} ${system}`.toLowerCase();
  if (/microprocessor|microcontroller|controller|\bcpu\b|\bdsp\b/.test(text)) return "microcircuit-processor";
  if (/memory|\bram\b|\brom\b|eeprom|flash/.test(text)) return "microcircuit-memory";
  if (/hybrid/.test(text)) return "hybrid";
  if (/microcircuit|\bic\b|integrated circuit|\bgate\b|logic|op-?amp/.test(text)) return "microcircuit-logic";
  if (/tantalum/.test(text)) return "capacitor-tantalum";
  if (/alumin(i)?um/.test(text)) return "capacitor-aluminum";
  if (/mica/.test(text)) return "capacitor-mica";
  if (/film|polyester|polypropylene/.test(text)) return "capacitor-film";
  if (/glass/.test(text)) return "capacitor-glass";
  if (/capacitor|\bcap\b/.test(text)) return "capacitor-ceramic";
  if (/resistor|\bres\b/.test(text)) return /variable|potentiometer|trimmer/.test(text) ? "resistor-variable" : "resistor-film";
  if (/thermistor/.test(text)) return "resistor-thermistor";
  if (/transformer/.test(text)) return "transformer";
  if (/inductor|choke|coil/.test(text)) return "inductor";
  if (/\bled\b|light.?emitting/.test(text)) return "led";
  if (/zener|reference diode/.test(text)) return "diode-zener";
  if (/diode|rectifier/.test(text)) return /high.?frequency|schottky|fast/.test(text) ? "diode-hf" : "diode-lf";
  if (/mosfet|\bfet\b|field.?effect/.test(text)) return "fet";
  if (/thyristor|\bscr\b|triac/.test(text)) return "thyristor";
  if (/transistor/.test(text)) return /power/.test(text) ? "transistor-power" : /high.?frequency|\brf\b/.test(text) ? "transistor-hf" : "transistor-lf";
  if (/relay/.test(text)) return "relay";
  if (/switch/.test(text)) return "switch";
  if (/connector|terminal|plug/.test(text)) return "connector";
  if (/pcb|printed circuit|board/.test(text)) return "pcb";
  if (/crystal|oscillator/.test(text)) return "crystal";
  if (/fuse/.test(text)) return "fuse";
  if (/lamp|indicator/.test(text)) return "lamp";
  return "generic";
}

const nonNegative = (value: unknown) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
};

function cloneTemplate<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function cloneLccInputs(defaults: LccInputs, ...overrides: Partial<LccInputs>[]): LccInputs {
  return Object.assign({}, defaults, ...overrides);
}

export function makePmTask(defaults: LccPmTask, inputs: LccInputs): LccPmTask {
  return { ...cloneTemplate(defaults), id: newClientId("pm"), downtimeCostPerHour: inputs.defaultDowntimeCostPerHour };
}

export function makeCmProfile(defaults: LccCmProfile, inputs: LccInputs): LccCmProfile {
  return { ...cloneTemplate(defaults), downtimeCostPerHour: inputs.defaultDowntimeCostPerHour };
}

function lccBaseFromRegister(asset: LccRegisterAsset): LccAssetBase {
  return {
    id: newClientId("lcc"),
    assetId: asset.id,
    tag: asset.tag,
    description: asset.description,
    system: asset.system,
    qty: Math.max(1, Math.round(nonNegative(asset.qty) || 1)),
    unitAcquisitionCost: 0,
    installationCost: 0,
    disposalCost: 0,
    lambda: nonNegative(asset.lambda),
    mttr: nonNegative(asset.mttr),
    criticality: asset.criticality,
    supportCostPerYear: 0,
  };
}

export function pmAssetFromRegisterClient(asset: LccRegisterAsset, defaults: LccBootstrap["defaults"], inputs: LccInputs): LccPmAsset {
  return { ...lccBaseFromRegister(asset), pmTasks: [makePmTask(defaults.pmTask, inputs)] };
}

export function cmAssetFromRegisterClient(asset: LccRegisterAsset, defaults: LccBootstrap["defaults"], inputs: LccInputs): LccCmAsset {
  return { ...lccBaseFromRegister(asset), cm: makeCmProfile(defaults.cmProfile, inputs) };
}

export function emptyPmAssetClient(defaults: LccBootstrap["defaults"], inputs: LccInputs): LccPmAsset {
  return {
    ...lccBaseFromRegister({ id: "", tag: "NEW-001", description: "New asset", system: "Unassigned", qty: 1, lambda: 0, mttr: 1, criticality: "Operational" }),
    pmTasks: [makePmTask(defaults.pmTask, inputs)],
  };
}

export function emptyCmAssetClient(defaults: LccBootstrap["defaults"], inputs: LccInputs): LccCmAsset {
  return {
    ...lccBaseFromRegister({ id: "", tag: "NEW-001", description: "New asset", system: "Unassigned", qty: 1, lambda: 0, mttr: 1, criticality: "Operational" }),
    cm: makeCmProfile(defaults.cmProfile, inputs),
  };
}

function clampServiceLevel(value: number) {
  if (!Number.isFinite(value)) return 0.95;
  return Math.min(0.9999, Math.max(0.5, value));
}

function baseSpare(defaults: SparesBootstrap["defaults"], inputs: SparesInputs) {
  const template = cloneTemplate(defaults.spare);
  return {
    ...template,
    id: newClientId("spare"),
    serviceLevel: clampServiceLevel(inputs.defaultServiceLevel),
    protectionPeriodDays: Math.max(1, inputs.defaultProtectionPeriodDays),
    operatingHoursPerYear: nonNegative(inputs.operatingHoursPerYear),
  };
}

export function spareFromRegisterClient(asset: SpareRegisterAsset, defaults: SparesBootstrap["defaults"], inputs: SparesInputs): SpareItem {
  return {
    ...baseSpare(defaults, inputs),
    assetId: asset.id,
    tag: asset.tag,
    description: asset.description,
    system: asset.system,
    criticality: asset.criticality || "Operational",
    qtyInstalled: Math.max(1, Math.round(nonNegative(asset.qty) || 1)),
    lambda: nonNegative(asset.lambda),
    mttr: nonNegative(asset.mttr),
    insurance: /safety/i.test(asset.criticality || ""),
  };
}

export function emptySpareClient(defaults: SparesBootstrap["defaults"], inputs: SparesInputs): SpareItem {
  return baseSpare(defaults, inputs);
}
