import { mockApi } from "@cbpupsis/account/testing";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";
import { UNAVAILABLE } from "./MonitoringPage";

const SUMMARY = "GET /superadmin/monitoring/summary";
const ERRORS = "GET /superadmin/monitoring/errors";
const ALERTS = "GET /superadmin/monitoring/alerts";

const summary = {
  uptime24h: 0.9995,
  uptime30d: 0.998,
  p90Ms: 120.4,
  p95Ms: 240.6,
  errorRate5xx: 0.0125,
  requestCount24h: 4800,
  lastHealthCheckAt: "2026-12-17T03:00:00Z",
};

const entry = {
  time: "2026-12-17T02:00:00Z",
  endpoint: "/api/v1/admin/users/{user_id}",
  status: 500,
  code: "INTERNAL_ERROR",
  requestId: "0b7c3e8e-0000-4000-8000-000000000001",
};

const firing = {
  name: "api-5xx-rate",
  state: "ALARM",
  startedAt: "2026-12-17T01:00:00Z",
  endedAt: null,
};
const cleared = {
  name: "health-check-failing",
  state: "OK",
  startedAt: "2026-12-15T01:00:00Z",
  endedAt: "2026-12-15T01:20:00Z",
};

const errorPage = (items = [entry], total = items.length) => ({
  status: 200,
  body: { items, total, limit: 25, offset: 0 },
});
const alertsOf = (active: unknown[], recent: unknown[] = []) => ({
  status: 200,
  body: { active, recent },
});
const unavailable = {
  status: 503,
  body: { code: "SERVICE_UNAVAILABLE", detail: "System health data is temporarily unavailable." },
  headers: { "Retry-After": "30" },
};

/** The time as the page writes it, so the test does not depend on the ICU version. */
const shown = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Manila",
  }).format(new Date(iso));

type Routes = Parameters<typeof mockApi>[0];

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(async () => {
  await session.signOut();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openPage(routes: Routes = {}, path = "/monitoring") {
  signInDirectly();
  const http = mockApi({
    "GET /superadmin/me": { status: 200, body: me },
    "POST /auth/superadmin/logout": { status: 204 },
    [SUMMARY]: { status: 200, body: summary },
    [ERRORS]: errorPage(),
    [ALERTS]: alertsOf([], [cleared]),
    ...routes,
  });
  renderApp(path);
  return { ...http, user: userEvent.setup() };
}

/** The query strings the page sent to `path`. */
function queries(path: string) {
  return vi
    .mocked(fetch)
    .mock.calls.map((call) => new URL(String(call[0])))
    .filter((url) => url.pathname === `/api/v1${path}`)
    .map((url) => Object.fromEntries(url.searchParams));
}

describe("Monitoring page (US-ADM-003)", () => {
  it("AC-ADM-003.1: shows uptime, p90 and p95, the 5xx rate, and the last health check", async () => {
    openPage();

    expect(await screen.findByText("99.95%")).toBeInTheDocument();
    expect(screen.getByText("Uptime, last 24 hours")).toBeInTheDocument();
    expect(screen.getByText("99.8%")).toBeInTheDocument();
    expect(screen.getByText("120 ms")).toBeInTheDocument();
    expect(screen.getByText("241 ms")).toBeInTheDocument();
    expect(screen.getByText("1.25%")).toBeInTheDocument();
    expect(screen.getByText(shown(summary.lastHealthCheckAt))).toBeInTheDocument();
  });

  it("AC-ADM-003.1: says there was no traffic instead of a zero percentile", async () => {
    openPage({
      [SUMMARY]: {
        status: 200,
        body: { ...summary, p90Ms: null, p95Ms: null, lastHealthCheckAt: null },
      },
    });
    expect(await screen.findAllByText("No traffic yet")).toHaveLength(2);
    expect(screen.getByText("No check yet")).toBeInTheDocument();
  });

  it("refreshes the summary every 60 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { called } = openPage();
    await screen.findByText("99.95%");
    const before = called(SUMMARY).length;

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    await waitFor(() => expect(called(SUMMARY).length).toBe(before + 1));
  });

  it("AC-ADM-003.2: lists each error's time, endpoint, status, code, and request id", async () => {
    openPage();

    const table = await screen.findByRole("table");
    const cells = within(table).getAllByRole("row")[1]!;
    expect(cells).toHaveTextContent(shown(entry.time));
    expect(cells).toHaveTextContent(entry.endpoint);
    expect(cells).toHaveTextContent("500");
    expect(cells).toHaveTextContent("INTERNAL_ERROR");
    expect(cells).toHaveTextContent(entry.requestId);
  });

  it("AC-ADM-003.3: reloads the error log with the date range, code, and status", async () => {
    const { user } = openPage();
    await screen.findByRole("table");

    await user.type(screen.getByLabelText("From (Manila time)"), "2026-12-10T08:00");
    await user.type(screen.getByLabelText("To (Manila time)"), "2026-12-17T08:00");
    await user.type(screen.getByRole("textbox", { name: "Error code" }), "INTERNAL_ERROR");
    await user.type(screen.getByRole("textbox", { name: "Status" }), "500");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() =>
      expect(queries("/superadmin/monitoring/errors")).toContainEqual({
        from: "2026-12-10T00:00:00.000Z",
        to: "2026-12-17T00:00:00.000Z",
        code: "INTERNAL_ERROR",
        status: "500",
        limit: "25",
        offset: "0",
      }),
    );
  });

  it("AC-ADM-003.3: shows a rejected filter next to its field", async () => {
    const { user } = openPage({
      [ERRORS]: [
        errorPage(),
        {
          status: 400,
          body: {
            code: "INVALID_INPUT",
            detail: "The date range may span at most 30 days",
            field: "from",
          },
        },
      ],
    });
    await screen.findByRole("table");

    const from = screen.getByLabelText("From (Manila time)");
    await user.type(from, "2026-10-01T08:00");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() =>
      expect(from).toHaveAccessibleDescription("The date range may span at most 30 days"),
    );
  });

  it("checks the status filter before sending it", async () => {
    const { user } = openPage();
    await screen.findByRole("table");
    const before = queries("/superadmin/monitoring/errors").length;

    await user.type(screen.getByRole("textbox", { name: "Status" }), "200");
    await user.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(screen.getByRole("textbox", { name: "Status" })).toHaveAccessibleDescription(
      "Enter an error status from 400 to 599.",
    );
    expect(queries("/superadmin/monitoring/errors")).toHaveLength(before);
  });

  it("says so when no error matches", async () => {
    openPage({ [ERRORS]: errorPage([]) });
    expect(await screen.findByText("No errors were logged for these filters.")).toBeInTheDocument();
  });

  it("AC-ADM-003.4: shows a banner naming the firing alarm and when it started", async () => {
    openPage({ [ALERTS]: alertsOf([firing]) });

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent("An alert is active");
    expect(banner).toHaveTextContent("api-5xx-rate");
    expect(banner).toHaveTextContent(`firing since ${shown(firing.startedAt)}`);
  });

  it("AC-ADM-003.4: shows the banner on other superadmin pages too", async () => {
    openPage(
      {
        [ALERTS]: alertsOf([firing]),
        "GET /superadmin/backups": {
          status: 200,
          body: { items: [], total: 0, retentionDays: 30 },
        },
      },
      "/backups",
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("api-5xx-rate");
  });

  it("AC-ADM-003.5: drops the banner once cleared and lists the alarm with its start and end", async () => {
    openPage({ [ALERTS]: alertsOf([], [cleared]) });

    const list = await screen.findByRole("list", { name: "Recent alerts" });
    expect(list).toHaveTextContent("health-check-failing");
    expect(list).toHaveTextContent(`Started ${shown(cleared.startedAt)}`);
    expect(list).toHaveTextContent(`ended ${shown(cleared.endedAt)}`);
    expect(screen.queryByText("An alert is active")).not.toBeInTheDocument();
  });

  it("shows the unavailable message with a Retry on 503, never zeros", async () => {
    const { user } = openPage({
      [SUMMARY]: [unavailable, { status: 200, body: summary }],
    });

    expect(await screen.findByText(new RegExp(UNAVAILABLE))).toBeInTheDocument();
    expect(screen.queryByText("0%")).not.toBeInTheDocument();
    expect(screen.queryByText("Uptime, last 24 hours")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry loading platform health" }));
    expect(await screen.findByText("99.95%")).toBeInTheDocument();
  });

  it("shows loading messages while the data loads", async () => {
    openPage({ [SUMMARY]: "pending", [ERRORS]: "pending", [ALERTS]: "pending" });
    expect(await screen.findByText("Loading platform health…")).toBeInTheDocument();
    expect(screen.getByText("Loading the error log…")).toBeInTheDocument();
    expect(screen.getByText("Loading alerts…")).toBeInTheDocument();
  });

  it("refuses a session that is not a superadministrator's, with no retry", async () => {
    const refused = { status: 403, body: { code: "SUPERADMIN_ROLE_REQUIRED", detail: "No." } };
    openPage({ [SUMMARY]: refused, [ERRORS]: refused, [ALERTS]: refused });

    expect(
      (await screen.findAllByText("Only superadministrators can see system health.")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
  });

  it("passes axe with data and with an active alert", async () => {
    openPage({ [ALERTS]: alertsOf([firing], [cleared]) });
    await screen.findByRole("table");
    await screen.findByRole("list", { name: "Recent alerts" });
    expect((await axe.run(document.body)).violations).toEqual([]);
  });
});
