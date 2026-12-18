import type { ApiClient } from "../api/client";
import * as parse from "../api/parse";

/**
 * The academic performance reports behind the admin reports page (US-RPT-002, API #200).
 * Contract: `GET /admin/reports/grade-distribution`, `/standing`, `/retention`, and each
 * `/export`, in the API's docs/openapi.json. The API scopes every count to the caller (Chair:
 * department, Dean: college, Registrar: all). A group of 1 to 4 students comes back with
 * `suppressed: true` and null numbers (AC-RPT-002.6). Mean and pass rate are decimal strings.
 */

export type AcademicExportFormat = "csv" | "pdf";

export interface GradeDistributionFilters {
  termId: string;
  courseId: string;
}

export interface StandingReportFilters {
  termId: string;
  /** Program code, such as `BSCS`. Left out for every program in scope. */
  programCode?: string;
}

export interface RetentionReportFilters {
  /** Four-digit entry year, such as `2023`. */
  entryYear: string;
}

export interface GradeDistributionSection {
  sectionId: string;
  sectionName: string;
  count: number | null;
  suppressed: boolean;
  counts: Record<string, number> | null;
  mean: string | null;
  passRate: string | null;
}

export interface GradeDistributionReport {
  termId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  marks: string[];
  sections: GradeDistributionSection[];
}

export interface StandingReportRow {
  programCode: string;
  programName: string;
  yearLevel: number;
  count: number | null;
  suppressed: boolean;
  tiers: Record<string, number> | null;
}

export interface StandingReport {
  termId: string;
  programCode: string | null;
  tiers: string[];
  rows: StandingReportRow[];
}

export interface RetentionTermRow {
  termId: string;
  academicYear: string;
  semester: string;
  enrolled: number | null;
}

export interface RetentionReport {
  entryYear: number;
  cohortSize: number | null;
  suppressed: boolean;
  terms: RetentionTermRow[];
  shifted: number | null;
  dropped: number | null;
  graduated: number | null;
}

function nullableCount(value: unknown): number | null {
  return value === null || value === undefined ? null : parse.nonNegativeInteger(value);
}

function nullableDecimal(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value) ? value : parse.invalid();
}

function countMap(value: unknown): Record<string, number> | null {
  if (value === null || value === undefined) return null;
  const raw = parse.record(value);
  return Object.fromEntries(
    Object.entries(raw).map(([key, n]) => [key, parse.nonNegativeInteger(n)]),
  );
}

function strings(value: unknown): string[] {
  return parse.array(value).map(parse.string);
}

export function parseGradeDistributionReport(value: unknown): GradeDistributionReport {
  const raw = parse.record(value);
  return {
    termId: parse.string(raw.termId),
    courseId: parse.string(raw.courseId),
    courseCode: parse.string(raw.courseCode),
    courseTitle: parse.string(raw.courseTitle),
    marks: strings(raw.marks),
    sections: parse.array(raw.sections).map((item) => {
      const row = parse.record(item);
      return {
        sectionId: parse.string(row.sectionId),
        sectionName: parse.string(row.sectionName),
        count: nullableCount(row.count),
        suppressed: parse.boolean(row.suppressed),
        counts: countMap(row.counts),
        mean: nullableDecimal(row.mean),
        passRate: nullableDecimal(row.passRate),
      };
    }),
  };
}

export function parseStandingReport(value: unknown): StandingReport {
  const raw = parse.record(value);
  return {
    termId: parse.string(raw.termId),
    programCode: parse.optionalString(raw.programCode),
    tiers: strings(raw.tiers),
    rows: parse.array(raw.rows).map((item) => {
      const row = parse.record(item);
      return {
        programCode: parse.string(row.programCode),
        programName: parse.string(row.programName),
        yearLevel: parse.nonNegativeInteger(row.yearLevel),
        count: nullableCount(row.count),
        suppressed: parse.boolean(row.suppressed),
        tiers: countMap(row.tiers),
      };
    }),
  };
}

export function parseRetentionReport(value: unknown): RetentionReport {
  const raw = parse.record(value);
  return {
    entryYear: parse.nonNegativeInteger(raw.entryYear),
    cohortSize: nullableCount(raw.cohortSize),
    suppressed: parse.boolean(raw.suppressed),
    terms: parse.array(raw.terms).map((item) => {
      const row = parse.record(item);
      return {
        termId: parse.string(row.termId),
        academicYear: parse.string(row.academicYear),
        semester: parse.string(row.semester),
        enrolled: nullableCount(row.enrolled),
      };
    }),
    shifted: nullableCount(raw.shifted),
    dropped: nullableCount(raw.dropped),
    graduated: nullableCount(raw.graduated),
  };
}

/** A query string from the set filters; blank optional values are left out. */
export function academicReportQuery(filters: object, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (typeof value === "string" && value.trim()) params.set(key, value.trim());
  }
  return params.toString();
}

const BASE = "/admin/reports";

/** The academic report endpoints; `createAdminReportsApi` (admin.ts) includes these. */
export function academicReportEndpoints(client: ApiClient) {
  const read = (path: string, token: string, filters: object, signal?: AbortSignal) =>
    client.request(`${BASE}/${path}?${academicReportQuery(filters)}`, {
      method: "GET",
      accessToken: token,
      signal,
    });
  const file = (path: string, token: string, filters: object, format: AcademicExportFormat) =>
    client.requestBlob(`${BASE}/${path}/export?${academicReportQuery(filters, { format })}`, {
      accessToken: token,
      timeoutMs: 60_000,
    });
  return {
    async gradeDistribution(
      accessToken: string,
      filters: GradeDistributionFilters,
      signal?: AbortSignal,
    ): Promise<GradeDistributionReport> {
      return parseGradeDistributionReport(
        await read("grade-distribution", accessToken, filters, signal),
      );
    },
    exportGradeDistribution(
      accessToken: string,
      filters: GradeDistributionFilters,
      format: AcademicExportFormat,
    ): Promise<Blob> {
      return file("grade-distribution", accessToken, filters, format);
    },
    async standing(
      accessToken: string,
      filters: StandingReportFilters,
      signal?: AbortSignal,
    ): Promise<StandingReport> {
      return parseStandingReport(await read("standing", accessToken, filters, signal));
    },
    exportStanding(
      accessToken: string,
      filters: StandingReportFilters,
      format: AcademicExportFormat,
    ): Promise<Blob> {
      return file("standing", accessToken, filters, format);
    },
    async retention(
      accessToken: string,
      filters: RetentionReportFilters,
      signal?: AbortSignal,
    ): Promise<RetentionReport> {
      return parseRetentionReport(await read("retention", accessToken, filters, signal));
    },
    exportRetention(
      accessToken: string,
      filters: RetentionReportFilters,
      format: AcademicExportFormat,
    ): Promise<Blob> {
      return file("retention", accessToken, filters, format);
    },
  };
}
