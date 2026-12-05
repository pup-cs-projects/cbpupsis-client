import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type { StandingAppeal } from "@cbpupsis/shared/standing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import type { StandingAppealsDataSource } from "./dataSource";
import { StandingAppealsPage } from "./StandingAppealsPage";

const pending: StandingAppeal = {
  appealId: "40000000-0000-4000-8000-000000000001",
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
  academicTermId: "30000000-0000-4000-8000-000000000001",
  term: "2025-2026 Second Semester",
  currentStanding: "Probation",
  reason: "Medical absence during finals week.",
  state: "PENDING_REVIEW",
  remarks: null,
  resolvedAt: null,
  createdAt: "2026-07-01T02:00:00Z",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  programCode: "BSCS",
  department: "Computer Science",
  college: "CCIS",
};
const granted: StandingAppeal = {
  ...pending,
  appealId: "40000000-0000-4000-8000-000000000002",
  studentName: "Maria Clara",
  studentNumber: "2022-00111-MN-0",
  currentStanding: "College Dropping",
  state: "GRANTED",
  remarks: "Medical records verified.",
  resolvedAt: "2026-07-05T02:00:00Z",
};

function apiError(status: number, code: string) {
  return new ApiError(status, code, { detail: "API wording" });
}

function sourceFor(overrides: Partial<StandingAppealsDataSource> = {}): StandingAppealsDataSource {
  return {
    list: vi.fn(() => Promise.resolve([pending, granted])),
    decide: vi.fn((_id: string, input: { decision: "GRANT" | "DENY"; remarks: string }) =>
      Promise.resolve({
        ...pending,
        state: input.decision === "GRANT" ? ("GRANTED" as const) : ("DENIED" as const),
        remarks: input.remarks,
      }),
    ),
    ...overrides,
  };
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

function openPage(position: string, source: StandingAppealsDataSource = sourceFor()) {
  signInDirectly();
  mockApi({
    "GET /admin/me": {
      status: 200,
      body: { ...me, position, college_id: "college-1", department_id: "dept-1" },
    },
    "GET /users/me": { status: 200, body: { full_name: "Admin User", email: me.email } },
    "POST /auth/admin/logout": { status: 204 },
  });
  const router = createPortalRouter({
    config: account,
    signIn: () => <p>Sign in</p>,
    dashboard: () => <p>Dashboard</p>,
    history: createMemoryHistory({ initialEntries: ["/standing-appeals"] }),
    extraRoutes: (root) => [
      createRoute({
        getParentRoute: () => root,
        path: "/standing-appeals",
        component: () => <StandingAppealsPage dataSource={source} />,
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

const table = () => screen.findByRole("table");
const grantButton = () => screen.queryByRole("button", { name: "Grant appeal of Juan Dela Cruz" });
const denyButton = () => screen.queryByRole("button", { name: "Deny appeal of Juan Dela Cruz" });

async function openDecision(view: ReturnType<typeof openPage>, decision: "Grant" | "Deny") {
  await table();
  await view.user.click(
    screen.getByRole("button", { name: `${decision} appeal of Juan Dela Cruz` }),
  );
  return screen.findByRole("dialog", { name: `${decision} appeal` });
}

async function expectNoAxeViolations() {
  const results = await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } });
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

describe("Standing appeals page by role (US-ACAD-001)", () => {
  it("AC-ACAD-001.12: as Chair, lists the appeals the API returns, read only", async () => {
    const view = openPage("chairperson");
    await table();
    expect(screen.getByText(/Appeals from your department/)).toBeInTheDocument();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Juan Dela Cruz");
    expect(rows[1]).toHaveTextContent("2025-2026 Second Semester");
    expect(rows[1]).toHaveTextContent("Probation");
    expect(rows[1]).toHaveTextContent("Medical absence during finals week.");
    expect(rows[1]).toHaveTextContent("Pending review");
    expect(grantButton()).toBeNull();
    expect(denyButton()).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Decision" })).toBeNull();
    expect(view.source.list).toHaveBeenCalledTimes(1);
  });

  it("AC-ACAD-001.12: as Dean, shows Grant and Deny on pending appeals only", async () => {
    openPage("dean");
    await table();
    expect(screen.getByText(/Appeals from your college/)).toBeInTheDocument();
    expect(grantButton()).toBeEnabled();
    expect(denyButton()).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Grant appeal of Maria Clara" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Deny appeal of Maria Clara" })).toBeNull();
  });

  it("AC-ACAD-001.12: as Registrar, lists every appeal the API returns, read only", async () => {
    openPage("registrar");
    await table();
    expect(screen.getByText(/Appeals from every college/)).toBeInTheDocument();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
    expect(grantButton()).toBeNull();
    expect(denyButton()).toBeNull();
  });

  it("AC-ACAD-001.12: never filters the API's rows by role", async () => {
    // A Chair is shown exactly what the API returned, even a row from another college.
    openPage(
      "chairperson",
      sourceFor({ list: vi.fn(() => Promise.resolve([{ ...granted, college: "COE" }])) }),
    );
    await table();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
  });

  it("shows each state as an icon and text, never color alone", async () => {
    openPage("registrar");
    await table();
    const state = screen.getByText("Granted").closest("span")!;
    expect(state.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(screen.getByText("Medical records verified.")).toBeInTheDocument();
  });

  // Advisors are faculty, not an admin position, so they never reach this portal; Finance does.
  it.each(["finance"])(
    "opened directly by %s, says the page is not available and loads nothing",
    async (position) => {
      const view = openPage(position);
      expect(
        await screen.findByText("This page is not available to your role."),
      ).toBeInTheDocument();
      expect(view.source.list).not.toHaveBeenCalled();
    },
  );

  it("treats a 403 from the list as not available to the role", async () => {
    openPage(
      "dean",
      sourceFor({ list: vi.fn(() => Promise.reject(apiError(403, "AUTH_INSUFFICIENT_ROLE"))) }),
    );
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
  });

  it.each([
    ["chairperson", true],
    ["dean", true],
    ["registrar", true],
    ["finance", false],
  ])("nav: %s sees the Standing appeals link under Academics: %s", async (position, shown) => {
    const view = openPage(position);
    await screen.findByRole("heading", { name: "Standing appeals" });
    await view.user.click(screen.getAllByRole("button", { name: "Academics" })[0]!);
    if (shown) {
      expect(await screen.findByRole("link", { name: "Standing appeals" })).toHaveAttribute(
        "href",
        "/standing-appeals",
      );
    } else {
      await waitFor(() =>
        expect(screen.queryByRole("link", { name: "Standing appeals" })).toBeNull(),
      );
    }
  });
});

describe("Dean decisions (US-ACAD-001)", () => {
  it("grants with remarks and shows the new state", async () => {
    const view = openPage("dean");
    const dialog = await openDecision(view, "Grant");
    await view.user.type(
      within(dialog).getByLabelText("Remarks (required)"),
      " Records verified. ",
    );
    await view.user.click(within(dialog).getByRole("button", { name: "Grant appeal" }));
    expect(await screen.findByText("Appeal granted.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(pending.appealId, {
      decision: "GRANT",
      remarks: "Records verified.",
    });
  });

  it.each(["Grant", "Deny"] as const)(
    "%s without remarks asks: Give a reason., and sends nothing",
    async (decision) => {
      const view = openPage("dean");
      const dialog = await openDecision(view, decision);
      await view.user.click(within(dialog).getByRole("button", { name: `${decision} appeal` }));
      expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give a reason.");
      expect(view.source.decide).not.toHaveBeenCalled();
    },
  );

  it("422 DECISION_REMARKS_REQUIRED shows: Give a reason.", async () => {
    const view = openPage(
      "dean",
      sourceFor({
        decide: vi.fn(() => Promise.reject(apiError(422, "DECISION_REMARKS_REQUIRED"))),
      }),
    );
    const dialog = await openDecision(view, "Deny");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "No.");
    await view.user.click(within(dialog).getByRole("button", { name: "Deny appeal" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give a reason.");
  });

  it("409 REQUEST_ALREADY_DECIDED reloads the row with: Already decided.", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce([pending])
      .mockResolvedValue([{ ...pending, state: "DENIED", remarks: "Decided elsewhere." }]);
    const view = openPage(
      "dean",
      sourceFor({
        list,
        decide: vi.fn(() => Promise.reject(apiError(409, "REQUEST_ALREADY_DECIDED"))),
      }),
    );
    const dialog = await openDecision(view, "Grant");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "Verified.");
    await view.user.click(within(dialog).getByRole("button", { name: "Grant appeal" }));
    expect(await screen.findByText("Already decided.")).toBeInTheDocument();
    expect(await screen.findByText("Denied")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(grantButton()).toBeNull();
  });

  it("AC-ACAD-001.12: 404 RESOURCE_NOT_FOUND removes the row", async () => {
    const view = openPage(
      "dean",
      sourceFor({ decide: vi.fn(() => Promise.reject(apiError(404, "RESOURCE_NOT_FOUND"))) }),
    );
    const dialog = await openDecision(view, "Deny");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "Not supported.");
    await view.user.click(within(dialog).getByRole("button", { name: "Deny appeal" }));
    await waitFor(() => expect(screen.queryByText("Juan Dela Cruz")).toBeNull());
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
    expect(
      screen.getByText("That appeal is no longer available to you, so it was removed."),
    ).toBeInTheDocument();
  });
});

describe("Standing appeals loading, empty, and error", () => {
  it("shows a loading message", async () => {
    openPage(
      "registrar",
      sourceFor({ list: vi.fn(() => new Promise<StandingAppeal[]>(() => {})) }),
    );
    expect(await screen.findByText("Loading standing appeals…")).toBeInTheDocument();
  });

  it("says when there are no appeals", async () => {
    openPage("registrar", sourceFor({ list: vi.fn(() => Promise.resolve([])) }));
    expect(await screen.findByText("No standing appeals to show.")).toBeInTheDocument();
  });

  it("offers Retry on an error, and recovers", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(apiError(500, "INTERNAL_ERROR"))
      .mockResolvedValue([pending]);
    const view = openPage("registrar", sourceFor({ list }));
    expect(await screen.findByText(/We couldn't load the standing appeals\./)).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Juan Dela Cruz")).toBeInTheDocument();
  });
});

describe("Standing appeals accessibility", () => {
  it("lets the Dean deny with the keyboard alone", async () => {
    const view = openPage("dean");
    await table();
    denyButton()!.focus();
    await view.user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Deny appeal" });
    const remarks = within(dialog).getByLabelText("Remarks (required)");
    await waitFor(() => expect(remarks).toHaveFocus());
    await view.user.keyboard("Records do not support the claim.");
    await view.user.tab();
    await view.user.tab();
    expect(within(dialog).getByRole("button", { name: "Deny appeal" })).toHaveFocus();
    await view.user.keyboard("{Enter}");
    expect(await screen.findByText("Appeal denied.")).toBeInTheDocument();
  });

  it.each(["chairperson", "dean", "registrar"])(
    "AC-ACAD-001.12: works at 320px and has no axe violations as %s",
    async (position) => {
      vi.stubGlobal("innerWidth", 320);
      window.dispatchEvent(new Event("resize"));
      openPage(position);
      await table();
      // The table scrolls inside a focusable region rather than widening the page.
      const region = screen.getByRole("region", { name: "Standing appeals table" });
      expect(region).toHaveClass("overflow-x-auto");
      expect(region).toHaveAttribute("tabindex", "0");
      await expectNoAxeViolations();
    },
  );

  it("has no axe violations with the Dean's decision dialog open", async () => {
    const view = openPage("dean");
    await openDecision(view, "Grant");
    await expectNoAxeViolations();
  });
});
