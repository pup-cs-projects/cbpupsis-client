import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as parse from "../api/parse";

// Hand-written until src/api/schema.gen.ts is regenerated from an API that serves the monitoring
// endpoints (US-ADM-003). The shapes follow the API's monitoring schemas, all camelCase:
// HealthSummaryRead, ErrorPage, and AlertsRead.

/** Platform health over the last 24 hours and 30 days (AC-ADM-003.1). */
export interface HealthSummary {
  /** 0 to 1. */
  uptime24h: number;
  /** 0 to 1. */
  uptime30d: number;
  /** Null only when there was no traffic. */
  p90Ms: number | null;
  p95Ms: number | null;
  /** 0 to 1. */
  errorRate5xx: number;
  requestCount24h: number;
  /** ISO 8601 instant, or null before the first health check. */
  lastHealthCheckAt: string | null;
}

/** One logged error response (AC-ADM-003.2). Holds no personal data. */
export interface ErrorEntry {
  time: string;
  /** The route template, such as `/api/v1/admin/users/{user_id}`. */
  endpoint: string;
  status: number;
  code: string | null;
  requestId: string | null;
}

export interface ErrorPage {
  items: ErrorEntry[];
  total: number;
  limit: number;
  offset: number;
}

/** The error log's filters (AC-ADM-003.3). Dates are ISO 8601 instants. */
export interface ErrorFilters {
  from?: string;
  to?: string;
  code?: string;
  status?: number;
}

/** One period an alarm spent firing (AC-ADM-003.4, AC-ADM-003.5). */
export interface Alert {
  name: string;
  /** `ALARM` while it still fires, `OK` once it cleared. */
  state: string;
  startedAt: string;
  endedAt: string | null;
}

export interface Alerts {
  /** Firing now: drives the banner on every superadmin page. */
  active: Alert[];
  /** Fired and cleared in the last 30 days, newest first. */
  recent: Alert[];
}

/** The refusal codes the monitoring endpoints answer with (ERROR-CODES.md). */
export const MONITORING_ERROR = {
  unavailable: "SERVICE_UNAVAILABLE",
  invalidInput: "INVALID_INPUT",
  superadminRequired: "SUPERADMIN_ROLE_REQUIRED",
} as const;

/** True when CloudWatch could not be read (503): show that, never zeros. */
export function isMonitoringUnavailable(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.status === 503 || error.code === MONITORING_ERROR.unavailable)
  );
}

/** The filter a 400 INVALID_INPUT names (`from`, `code`, `status`, `offset`), if any. */
export function invalidFilter(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== MONITORING_ERROR.invalidInput) return null;
  const field = error.details?.field;
  return typeof field === "string" ? field : null;
}

function ratio(value: unknown): number {
  return typeof value === "number" && value >= 0 && value <= 1 ? value : parse.invalid();
}

function optionalMs(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : parse.invalid();
}

function parseSummary(value: unknown): HealthSummary {
  const raw = parse.record(value);
  return {
    uptime24h: ratio(raw.uptime24h),
    uptime30d: ratio(raw.uptime30d),
    p90Ms: optionalMs(raw.p90Ms),
    p95Ms: optionalMs(raw.p95Ms),
    errorRate5xx: ratio(raw.errorRate5xx),
    requestCount24h: parse.nonNegativeInteger(raw.requestCount24h),
    lastHealthCheckAt: parse.optionalString(raw.lastHealthCheckAt),
  };
}

function parseEntry(value: unknown): ErrorEntry {
  const raw = parse.record(value);
  return {
    time: parse.string(raw.time),
    endpoint: parse.string(raw.endpoint),
    status: parse.nonNegativeInteger(raw.status),
    code: parse.optionalString(raw.code),
    requestId: parse.optionalString(raw.requestId),
  };
}

function parseErrorPage(value: unknown): ErrorPage {
  const raw = parse.record(value);
  return {
    items: parse.array(raw.items).map(parseEntry),
    total: parse.nonNegativeInteger(raw.total),
    limit: parse.nonNegativeInteger(raw.limit),
    offset: parse.nonNegativeInteger(raw.offset),
  };
}

function parseAlert(value: unknown): Alert {
  const raw = parse.record(value);
  return {
    name: parse.string(raw.name),
    state: parse.string(raw.state),
    startedAt: parse.string(raw.startedAt),
    endedAt: parse.optionalString(raw.endedAt),
  };
}

function parseAlerts(value: unknown): Alerts {
  const raw = parse.record(value);
  return {
    active: parse.array(raw.active).map(parseAlert),
    recent: parse.array(raw.recent).map(parseAlert),
  };
}

/** The error log's query string. */
export function errorQuery(filters: ErrorFilters, page: { limit: number; offset: number }) {
  const query = new URLSearchParams();
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.code) query.set("code", filters.code);
  if (filters.status !== undefined) query.set("status", String(filters.status));
  query.set("limit", String(page.limit));
  query.set("offset", String(page.offset));
  return `?${query.toString()}`;
}

/** The Superadmin monitoring endpoints (US-ADM-003). An Admin session gets 403. */
export function createSuperadminMonitoringApi(client: ApiClient) {
  const get = (path: string, accessToken: string, signal?: AbortSignal) =>
    client.request(`/superadmin/monitoring${path}`, { method: "GET", accessToken, signal });
  return {
    async summary(accessToken: string, signal?: AbortSignal): Promise<HealthSummary> {
      return parseSummary(await get("/summary", accessToken, signal));
    },

    async errors(
      accessToken: string,
      filters: ErrorFilters,
      page: { limit: number; offset: number },
      signal?: AbortSignal,
    ): Promise<ErrorPage> {
      return parseErrorPage(await get(`/errors${errorQuery(filters, page)}`, accessToken, signal));
    },

    async alerts(accessToken: string, signal?: AbortSignal): Promise<Alerts> {
      return parseAlerts(await get("/alerts", accessToken, signal));
    },
  };
}

export type SuperadminMonitoringApi = ReturnType<typeof createSuperadminMonitoringApi>;
