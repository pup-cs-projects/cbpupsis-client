import type { ApiClient } from "../api/client";
import * as parse from "../api/parse";

/**
 * The financial reports behind the admin reports page, for Finance only (US-RPT-003, API #202).
 * Contract: `GET /admin/reports/collections`, `/revenue`, and each `/export`, in the API's
 * docs/openapi.json. Totals only, never a student's name or number. Every amount and the
 * collection rate are decimal strings with two places; `collectionRate` is null when nothing
 * is owed.
 */

export type FinancialExportFormat = "csv" | "pdf";

export interface CollectionsReportFilters {
  termId: string;
}

export interface RevenueReportFilters {
  fromTermId: string;
  toTermId: string;
}

export interface CollectionFigures {
  assessed: string;
  fheCovered: string;
  collected: string;
  outstanding: string;
  collectionRate: string | null;
}

export interface CollectionProgramRow extends CollectionFigures {
  programId: string;
  programCode: string;
  programName: string;
}

export interface CollectionsReport {
  termId: string;
  academicYear: string;
  semester: string;
  programs: CollectionProgramRow[];
  overall: CollectionFigures;
}

export interface RevenueRow {
  termId: string;
  academicYear: string;
  semester: string;
  programId: string;
  programCode: string;
  programName: string;
  feeType: string;
  collected: string;
}

export interface RevenueReport {
  fromTermId: string;
  toTermId: string;
  feeTypes: string[];
  rows: RevenueRow[];
  collected: string;
}

const DECIMAL = /^-?\d+\.\d{2}$/;

function money(value: unknown): string {
  return typeof value === "string" && DECIMAL.test(value) ? value : parse.invalid();
}

function figures(raw: Record<string, unknown>): CollectionFigures {
  return {
    assessed: money(raw.assessed),
    fheCovered: money(raw.fheCovered),
    collected: money(raw.collected),
    outstanding: money(raw.outstanding),
    collectionRate:
      raw.collectionRate === null || raw.collectionRate === undefined
        ? null
        : money(raw.collectionRate),
  };
}

export function parseCollectionsReport(value: unknown): CollectionsReport {
  const raw = parse.record(value);
  return {
    termId: parse.string(raw.termId),
    academicYear: parse.string(raw.academicYear),
    semester: parse.string(raw.semester),
    programs: parse.array(raw.programs).map((item) => {
      const row = parse.record(item);
      return {
        programId: parse.string(row.programId),
        programCode: parse.string(row.programCode),
        programName: parse.string(row.programName),
        ...figures(row),
      };
    }),
    overall: figures(parse.record(raw.overall)),
  };
}

export function parseRevenueReport(value: unknown): RevenueReport {
  const raw = parse.record(value);
  return {
    fromTermId: parse.string(raw.fromTermId),
    toTermId: parse.string(raw.toTermId),
    feeTypes: parse.array(raw.feeTypes).map(parse.string),
    rows: parse.array(raw.rows).map((item) => {
      const row = parse.record(item);
      return {
        termId: parse.string(row.termId),
        academicYear: parse.string(row.academicYear),
        semester: parse.string(row.semester),
        programId: parse.string(row.programId),
        programCode: parse.string(row.programCode),
        programName: parse.string(row.programName),
        feeType: parse.string(row.feeType),
        collected: money(row.collected),
      };
    }),
    collected: money(raw.collected),
  };
}

function query(filters: object, extra: Record<string, string> = {}): string {
  return new URLSearchParams({ ...(filters as Record<string, string>), ...extra }).toString();
}

const BASE = "/admin/reports";

/** The financial report endpoints; `createAdminReportsApi` (admin.ts) includes these. */
export function financialReportEndpoints(client: ApiClient) {
  const read = (path: string, token: string, filters: object, signal?: AbortSignal) =>
    client.request(`${BASE}/${path}?${query(filters)}`, {
      method: "GET",
      accessToken: token,
      signal,
    });
  const file = (path: string, token: string, filters: object, format: FinancialExportFormat) =>
    client.requestBlob(`${BASE}/${path}/export?${query(filters, { format })}`, {
      accessToken: token,
      timeoutMs: 60_000,
    });
  return {
    async collections(
      accessToken: string,
      filters: CollectionsReportFilters,
      signal?: AbortSignal,
    ): Promise<CollectionsReport> {
      return parseCollectionsReport(await read("collections", accessToken, filters, signal));
    },
    exportCollections(
      accessToken: string,
      filters: CollectionsReportFilters,
      format: FinancialExportFormat,
    ): Promise<Blob> {
      return file("collections", accessToken, filters, format);
    },
    async revenue(
      accessToken: string,
      filters: RevenueReportFilters,
      signal?: AbortSignal,
    ): Promise<RevenueReport> {
      return parseRevenueReport(await read("revenue", accessToken, filters, signal));
    },
    exportRevenue(
      accessToken: string,
      filters: RevenueReportFilters,
      format: FinancialExportFormat,
    ): Promise<Blob> {
      return file("revenue", accessToken, filters, format);
    },
  };
}
