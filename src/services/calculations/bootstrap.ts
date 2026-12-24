import { apiFetch } from "@/lib/api-client";
/**
 * Copyright (c) 2026 RAMSport. All rights reserved.
 * Authenticated client for analysis metadata and boundary-only helper calls.
 */
import type { WeibullBootstrap, WeibullLru, WeibullMaterialLifeRow } from "@/lib/analysis-types";
import { postCalculation } from "./client";

const cache = new Map<string, Promise<unknown>>();

export function loadAnalysisBootstrap<T>(moduleName: "weibull" | "mil217f" | "fmeca" | "lcc-pm" | "lcc-cm" | "spares"): Promise<T> {
  const existing = cache.get(moduleName);
  if (existing) return existing as Promise<T>;
  const request = apiFetch(`/api/bootstrap/${moduleName}`, { cache: "no-store", credentials: "same-origin" })
    .then(async response => {
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(payload?.error || `Metadata request failed (${response.status}).`);
      }
      return response.json() as Promise<T>;
    })
    .catch(error => {
      cache.delete(moduleName);
      throw error;
    });
  cache.set(moduleName, request);
  return request;
}

export function loadWeibullBootstrap(): Promise<WeibullBootstrap> {
  return loadAnalysisBootstrap<WeibullBootstrap>("weibull");
}

export function evaluateMaterialRows(
  lrus: WeibullLru[],
  horizonYears: number,
  signal?: AbortSignal,
): Promise<{ rows: WeibullMaterialLifeRow[] }> {
  return postCalculation<{ rows: WeibullMaterialLifeRow[] }>("/api/weibull/material-life", { lrus, horizonYears }, signal);
}
