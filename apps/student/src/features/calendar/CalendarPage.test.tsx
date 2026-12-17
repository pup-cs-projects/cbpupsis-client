import { mockApi } from "@cbpupsis/account/testing";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const ROUTE = "GET /academic-calendar/terms";

const period = (type: string, start: string, end: string, isOpen = false) => ({
  type,
  start,
  end,
  startsAt: `${start}T00:00:00+08:00`,
  endsAt: `${end}T23:59:59+08:00`,
  isOpen,
});
const current = {
  termId: "t-1",
  academicYear: "2026-2027",
  semester: "FIRST",
  isCurrent: true,
  termStart: "2026-08-03",
  termEnd: "2026-12-18",
  finalExamsStart: "2026-12-07",
  enrollmentPeriods: [
    period("EARLY", "2026-06-01", "2026-06-30"),
    period("REGULAR", "2026-07-01", "2026-08-14", true),
  ],
  addDropDeadline: "2026-08-21",
  addDropDeadlineAt: "2026-08-21T23:59:59+08:00",
  gradeSubmissionDeadline: "2026-12-28",
  gradeSubmissionDeadlineAt: "2026-12-28T23:59:59+08:00",
  holidays: [
    { name: "Bonifacio Day", start: "2026-11-30", end: null },
    { name: "Christmas break", start: "2026-12-24", end: "2027-01-02" },
  ],
};
const next = {
  ...current,
  termId: "t-2",
  semester: "SECOND",
  isCurrent: false,
  termStart: "2027-01-11",
  termEnd: "2027-05-28",
  finalExamsStart: null,
  enrollmentPeriods: [period("REGULAR", "2026-12-01", "2027-01-08")],
  addDropDeadline: null,
  gradeSubmissionDeadline: null,
  holidays: [],
};

function openPage(routes: Parameters<typeof mockApi>[0] = {}) {
  signInDirectly();
  const api = mockApi({
    [ME_ROUTE]: { status: 200, body: me },
    [ROUTE]: { status: 200, body: { current, next } },
    ...routes,
  });
  renderApp("/calendar");
  return api;
}

afterEach(() => {
  session.signOut();
  vi.unstubAllGlobals();
});

describe("CalendarPage (US-ACAD-003)", () => {
  it("AC-ACAD-003.9: lists the current and next term's dates, periods, and holidays", async () => {
    openPage();
    const now = await screen.findByRole("region", { name: "Current term: 2026-2027 FIRST" });
    expect(within(now).getByText("August 3, 2026 to December 18, 2026")).toBeInTheDocument();
    expect(within(now).getByText("Regular enrollment")).toBeInTheDocument();
    expect(within(now).getByText("July 1, 2026 to August 14, 2026")).toBeInTheDocument();
    expect(within(now).getByText("Open now")).toBeInTheDocument();
    expect(within(now).getByText("August 21, 2026")).toBeInTheDocument();
    expect(within(now).getByText("November 30, 2026")).toBeInTheDocument();
    expect(within(now).getByText("December 24, 2026 to January 2, 2027")).toBeInTheDocument();
    const upcoming = screen.getByRole("region", { name: "Next term: 2026-2027 SECOND" });
    expect(within(upcoming).getByText("January 11, 2027 to May 28, 2027")).toBeInTheDocument();
    expect(within(upcoming).getByText("No holidays in this term.")).toBeInTheDocument();
    await expectNoA11yViolations(document.body);
  });

  it("AC-ACAD-003.9: says so when no term has been set", async () => {
    openPage({ [ROUTE]: { status: 200, body: { current: null, next: null } } });
    expect(
      await screen.findByText("The academic calendar has not been published yet."),
    ).toBeInTheDocument();
  });

  it("AC-ACAD-003.9: shows an error with Retry that reloads", async () => {
    const api = openPage({
      [ROUTE]: [
        { status: 503, body: { status: 503, message: "Down", detail: "Down" } },
        { status: 200, body: { current, next } },
      ],
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load the academic calendar.");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByRole("region", { name: "Current term: 2026-2027 FIRST" });
    expect(api.called(ROUTE)).toHaveLength(2);
  });
});
