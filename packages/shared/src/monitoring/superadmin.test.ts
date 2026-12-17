import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import {
  createSuperadminMonitoringApi,
  invalidFilter,
  isMonitoringUnavailable,
} from "./superadmin";

const api = createSuperadminMonitoringApi(createApiClient("http://api.test/api/v1"));

const summary = {
  uptime24h: 0.999,
  uptime30d: 0.9987,
  p90Ms: 120.5,
  p95Ms: null,
  errorRate5xx: 0.002,
  requestCount24h: 1200,
  lastHealthCheckAt: "2026-12-17T03:00:00Z",
};

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(
    async () => new Response(JSON.stringify(body), { status, headers }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("superadmin monitoring API (US-ADM-003)", () => {
  it("AC-ADM-003.1: reads the summary, keeping null percentiles as null", async () => {
    const fetchMock = respond(200, summary);
    await expect(api.summary("token")).resolves.toEqual(summary);
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "http://api.test/api/v1/superadmin/monitoring/summary",
    );
  });

  it("refuses an uptime outside 0 to 1", async () => {
    respond(200, { ...summary, uptime24h: 99.9 });
    await expect(api.summary("token")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("AC-ADM-003.2/.3: lists errors with the filters in the query", async () => {
    const entry = {
      time: "2026-12-17T02:00:00Z",
      endpoint: "/api/v1/admin/users/{user_id}",
      status: 500,
      code: "INTERNAL_ERROR",
      requestId: "0b7c3e8e-0000-4000-8000-000000000001",
    };
    const fetchMock = respond(200, { items: [entry], total: 1, limit: 25, offset: 0 });

    await expect(
      api.errors(
        "token",
        { from: "2026-12-10T00:00:00.000Z", code: "INTERNAL_ERROR", status: 500 },
        { limit: 25, offset: 0 },
      ),
    ).resolves.toEqual({ items: [entry], total: 1, limit: 25, offset: 0 });
    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.pathname).toBe("/api/v1/superadmin/monitoring/errors");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: "2026-12-10T00:00:00.000Z",
      code: "INTERNAL_ERROR",
      status: "500",
      limit: "25",
      offset: "0",
    });
  });

  it("names the filter a 400 INVALID_INPUT is about", async () => {
    respond(400, { code: "INVALID_INPUT", detail: "'from' must not be after 'to'", field: "from" });
    const error = await api.errors("token", {}, { limit: 25, offset: 0 }).catch((e: unknown) => e);
    expect(invalidFilter(error)).toBe("from");
  });

  it("AC-ADM-003.4/.5: reads active and recent alerts", async () => {
    const active = {
      name: "api-5xx-rate",
      state: "ALARM",
      startedAt: "2026-12-17T01:00:00Z",
      endedAt: null,
    };
    const recent = { ...active, state: "OK", endedAt: "2026-12-16T02:00:00Z" };
    respond(200, { active: [active], recent: [recent] });
    await expect(api.alerts("token")).resolves.toEqual({ active: [active], recent: [recent] });
  });

  it("reports a 503 as unavailable, never as data", async () => {
    respond(503, { code: "SERVICE_UNAVAILABLE", detail: "Unavailable." }, { "Retry-After": "30" });
    const error = await api.summary("token").catch((e: unknown) => e);
    expect(isMonitoringUnavailable(error)).toBe(true);
  });
});
