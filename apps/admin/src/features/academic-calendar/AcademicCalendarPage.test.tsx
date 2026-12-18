import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type { TermCalendar } from "@cbpupsis/shared/calendar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import { AcademicCalendarPage } from "./AcademicCalendarPage";
import type { CalendarDataSource } from "./dataSource";

const term: TermCalendar = {
  termId: "term-1",
  academicYear: "2098-2099",
  semester: "FIRST",
  isCurrent: true,
  termStart: "2098-08-03",
  termEnd: "2099-12-18",
  finalExamsStart: "2099-12-01",
  enrollmentPeriods: [
    { type: "EARLY", start: "2098-06-01", end: "2098-06-30", isOpen: false },
    { type: "REGULAR", start: "2098-07-01", end: "2099-11-30", isOpen: true },
  ],
  addDropDeadline: "2099-09-15",
  gradeSubmissionDeadline: "2099-12-30",
  holidays: [{ name: "Bonifacio Day", start: "2099-11-30", end: null }],
};

function apiError(
  status: number,
  code: string,
  details?: Record<string, unknown>,
  detail = "API words",
) {
  return new ApiError(status, code, { detail, details });
}
function sourceFor(overrides: Partial<CalendarDataSource> = {}): CalendarDataSource {
  return {
    list: vi.fn(() => Promise.resolve([term])),
    create: vi.fn((input) => Promise.resolve({ ...term, termId: "term-2", ...input })),
    update: vi.fn(() => Promise.resolve(term)),
    extend: vi.fn(() => Promise.resolve(term)),
    ...overrides,
  } as CalendarDataSource;
}

const methods = {
  showModal: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal"),
  close: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close"),
};
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      },
    },
    close: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.removeAttribute("open");
      },
    },
  });
});
afterEach(async () => {
  cleanup();
  for (const name of ["showModal", "close"] as const) {
    if (methods[name]) Object.defineProperty(HTMLDialogElement.prototype, name, methods[name]!);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
  await session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openPage(position: string, source: CalendarDataSource = sourceFor()) {
  signInDirectly();
  mockApi({
    "GET /admin/me": { status: 200, body: { ...me, position } },
    "GET /users/me": { status: 200, body: { full_name: "Admin User", email: me.email } },
    "POST /auth/admin/logout": { status: 204 },
  });
  const router = createPortalRouter({
    config: account,
    signIn: () => <p>Sign in</p>,
    dashboard: () => <p>Dashboard</p>,
    history: createMemoryHistory({ initialEntries: ["/academic-calendar"] }),
    extraRoutes: (root) => [
      createRoute({
        getParentRoute: () => root,
        path: "/academic-calendar",
        component: () => <AcademicCalendarPage dataSource={source} />,
      }),
    ],
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { source, user: userEvent.setup() };
}

const saveButton = () => screen.queryByRole("button", { name: "Save" });
async function registrarForm(source = sourceFor()) {
  const view = openPage("registrar", source);
  await screen.findByRole("button", { name: "Save" });
  return view;
}
async function noAxeViolations() {
  const results = await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } });
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

describe("Academic calendar page by role (US-ACAD-003)", () => {
  it("AC-ACAD-003.1: as Registrar, shows the term form with every date and a Save button", async () => {
    await registrarForm();
    for (const label of [
      "Academic year",
      "Term start",
      "Term end",
      "Final exams start",
      "Regular enrollment start",
      "Regular enrollment end",
      "Early enrollment start (optional)",
      "Late enrollment end (optional)",
      "Add and drop deadline",
      "Grade submission deadline",
    ])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByLabelText("Term start")).toHaveValue("2098-08-03");
    expect(screen.getByLabelText("Holiday 1 name")).toHaveValue("Bonifacio Day");
    await noAxeViolations();
  });

  it("AC-ACAD-003.1: saving an edited term sends every date as a Philippine calendar date", async () => {
    const view = await registrarForm();
    const end = screen.getByLabelText("Term end");
    await view.user.clear(end);
    await view.user.type(end, "2099-12-19");
    await view.user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Calendar saved.");
    expect(view.source.update).toHaveBeenCalledWith(
      "term-1",
      expect.objectContaining({
        academicYear: "2098-2099",
        termEnd: "2099-12-19",
        finalExamsStart: "2099-12-01",
        addDropDeadline: "2099-09-15",
        enrollmentPeriods: [
          { type: "EARLY", start: "2098-06-01", end: "2098-06-30" },
          { type: "REGULAR", start: "2098-07-01", end: "2099-11-30" },
        ],
        holidays: [{ name: "Bonifacio Day", start: "2099-11-30", end: null }],
      }),
    );
  });

  it("AC-ACAD-003.1: a new term is created, and an empty form asks for the missing dates", async () => {
    const view = await registrarForm(sourceFor({ list: vi.fn(() => Promise.resolve([])) }));
    expect(screen.getByRole("combobox", { name: "Term" })).toHaveValue("new");
    await view.user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findAllByText(/Enter a date\./)).not.toHaveLength(0);
    expect(view.source.create).not.toHaveBeenCalled();
    await view.user.type(screen.getByLabelText("Academic year"), "2099-2100");
    for (const [label, value] of [
      ["Term start", "2099-08-03"],
      ["Term end", "2099-12-18"],
      ["Final exams start", "2099-12-01"],
      ["Regular enrollment start", "2099-07-01"],
      ["Regular enrollment end", "2099-07-31"],
      ["Add and drop deadline", "2099-08-31"],
      ["Grade submission deadline", "2099-12-30"],
    ] as const)
      await view.user.type(screen.getByLabelText(label), value);
    await view.user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(view.source.create).toHaveBeenCalledTimes(1));
    expect(view.source.create).toHaveBeenCalledWith(
      expect.objectContaining({
        academicYear: "2099-2100",
        enrollmentPeriods: [{ type: "REGULAR", start: "2099-07-01", end: "2099-07-31" }],
      }),
    );
  });

  it.each(["dean", "chairperson"])(
    "AC-ACAD-003.10: as %s, shows the same dates with no edit controls",
    async (position) => {
      const view = openPage(position);
      await screen.findByRole("list", { hidden: false, name: "" }).catch(() => undefined);
      await screen.findByText("Bonifacio Day: November 30, 2099");
      expect(screen.getByText("July 1, 2098 to November 30, 2099")).toBeInTheDocument();
      expect(screen.getByText("September 15, 2099")).toBeInTheDocument();
      expect(saveButton()).toBeNull();
      expect(screen.queryByRole("button", { name: /Extend/ })).toBeNull();
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("option", { name: "New term" })).toBeNull();
      expect(view.source.list).toHaveBeenCalledTimes(1);
      await noAxeViolations();
    },
  );

  it("AC-ACAD-003.10: Finance is told the page is not available to its role", async () => {
    const view = openPage("finance");
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
    expect(view.source.list).not.toHaveBeenCalled();
  });

  it("AC-ACAD-003.2 to .4: a 422 CALENDAR_DATES_OUT_OF_ORDER marks both named date fields", async () => {
    const update = vi.fn(() =>
      Promise.reject(
        apiError(
          422,
          "CALENDAR_DATES_OUT_OF_ORDER",
          { fields: ["termStart", "termEnd"] },
          "termEnd must come after termStart.",
        ),
      ),
    );
    const view = await registrarForm(sourceFor({ update }));
    await view.user.click(screen.getByRole("button", { name: "Save" }));
    const message = "Term end must not be earlier than term start.";
    expect(await screen.findAllByText(`Error: ${message}`)).toHaveLength(2);
    expect(screen.getByLabelText("Term start")).toBeInvalid();
    expect(screen.getByLabelText("Term end")).toBeInvalid();
    expect(screen.getByLabelText("Term start")).toHaveAccessibleDescription(`Error: ${message}`);
    await noAxeViolations();
  });

  it("AC-ACAD-003.5: a 409 CALENDAR_PERIOD_CLOSED says the period cannot be changed", async () => {
    const update = vi.fn(() =>
      Promise.reject(apiError(409, "CALENDAR_PERIOD_CLOSED", { period: "EARLY" })),
    );
    const view = await registrarForm(sourceFor({ update }));
    await view.user.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("This period has ended and cannot be changed."),
    ).toBeInTheDocument();
  });

  it("AC-ACAD-003.1: a 409 CALENDAR_TERM_ALREADY_EXISTS tells the Registrar to edit that term", async () => {
    const update = vi.fn(() => Promise.reject(apiError(409, "CALENDAR_TERM_ALREADY_EXISTS")));
    const view = await registrarForm(sourceFor({ update }));
    await view.user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/already exist/)).toBeInTheDocument();
  });

  it("AC-ACAD-003.6: Extend lists only open periods and asks for a new end date and a required reason", async () => {
    const view = await registrarForm();
    expect(screen.getByRole("button", { name: "Extend Regular enrollment" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Extend Add and drop deadline" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Extend Early enrollment" })).toBeNull();
    await view.user.click(screen.getByRole("button", { name: "Extend Regular enrollment" }));
    const dialog = await screen.findByRole("dialog", { name: "Extend Regular enrollment" });
    await view.user.type(within(dialog).getByLabelText("New end date"), "2099-12-05");
    await view.user.click(
      within(dialog).getByRole("button", { name: "Extend Regular enrollment" }),
    );
    expect(
      await within(dialog).findByText("Error: Enter the reason for the extension."),
    ).toBeInTheDocument();
    expect(view.source.extend).not.toHaveBeenCalled();
    await view.user.type(within(dialog).getByLabelText("Reason (required)"), "Typhoon suspension");
    await view.user.click(
      within(dialog).getByRole("button", { name: "Extend Regular enrollment" }),
    );
    await screen.findByText("Regular enrollment extended.");
    expect(view.source.extend).toHaveBeenCalledWith("term-1", {
      period: "REGULAR",
      newEnd: "2099-12-05",
      reason: "Typhoon suspension",
    });
  });

  it("AC-ACAD-003.5: extending a period that has since closed shows the closed message", async () => {
    const extend = vi.fn(() =>
      Promise.reject(apiError(409, "CALENDAR_PERIOD_CLOSED", { period: "REGULAR" })),
    );
    const view = await registrarForm(sourceFor({ extend }));
    await view.user.click(screen.getByRole("button", { name: "Extend Regular enrollment" }));
    const dialog = await screen.findByRole("dialog");
    await view.user.type(within(dialog).getByLabelText("New end date"), "2099-12-05");
    await view.user.type(within(dialog).getByLabelText("Reason (required)"), "Typhoon");
    await view.user.click(
      within(dialog).getByRole("button", { name: "Extend Regular enrollment" }),
    );
    expect(
      await within(dialog).findByText("This period has ended and cannot be changed."),
    ).toBeInTheDocument();
  });

  it("AC-ACAD-003.2: an extension out of order marks the new end date and names the other date", async () => {
    const extend = vi.fn(() =>
      Promise.reject(
        apiError(
          422,
          "CALENDAR_DATES_OUT_OF_ORDER",
          {
            fields: ["enrollmentPeriods.REGULAR.end", "newEnd"],
          },
          "The new end date must be after the current end date.",
        ),
      ),
    );
    const view = await registrarForm(sourceFor({ extend }));
    await view.user.click(screen.getByRole("button", { name: "Extend Regular enrollment" }));
    const dialog = await screen.findByRole("dialog");
    await view.user.type(within(dialog).getByLabelText("New end date"), "2099-01-05");
    await view.user.type(within(dialog).getByLabelText("Reason (required)"), "Typhoon");
    await view.user.click(
      within(dialog).getByRole("button", { name: "Extend Regular enrollment" }),
    );
    expect(
      await within(dialog).findAllByText(/The new end date must be after the current end date/),
    ).not.toHaveLength(0);
    expect(within(dialog).getByLabelText("New end date")).toBeInvalid();
  });

  it("shows a loading message, then an error with Retry that reloads", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(apiError(503, "SERVICE_UNAVAILABLE"))
      .mockResolvedValue([term]);
    const view = openPage("dean", sourceFor({ list }));
    expect(await screen.findByText(/Loading the academic calendar/)).toBeInTheDocument();
    await view.user.click(await screen.findByRole("button", { name: "Retry" }));
    await screen.findByText("Bonifacio Day: November 30, 2099");
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("shows an empty message when no term exists for a read-only role", async () => {
    openPage("chairperson", sourceFor({ list: vi.fn(() => Promise.resolve([])) }));
    expect(
      await screen.findByText("No terms are on the academic calendar yet."),
    ).toBeInTheDocument();
  });
});
