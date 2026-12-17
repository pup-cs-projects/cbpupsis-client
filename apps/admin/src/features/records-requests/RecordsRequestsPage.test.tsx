import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type {
  AdminRecordsRequest,
  RecordsDecisionInput,
} from "@cbpupsis/shared/forms/records-requests";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import type { RecordsRequestsDataSource } from "./dataSource";
import { RecordsRequestsPage } from "./RecordsRequestsPage";

const pending: AdminRecordsRequest = {
  requestId: "70000000-0000-4000-8000-000000000001",
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
  type: "TRANSCRIPT",
  purpose: "Graduate school application",
  state: "PENDING_CLEARANCE",
  remarks: null,
  verificationCode: null,
  issuedAt: null,
  decidedAt: null,
  createdAt: "2026-12-01T02:00:00Z",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  programCode: "BSCS",
  department: "Computer Science",
  college: "CCIS",
};
const issued: AdminRecordsRequest = {
  ...pending,
  requestId: "70000000-0000-4000-8000-000000000002",
  studentNumber: "2022-00111-MN-0",
  studentName: "Maria Clara",
  type: "HONORABLE_DISMISSAL",
  purpose: "Transfer",
  state: "ISSUED",
  verificationCode: "vc-1",
  issuedAt: "2026-12-03T02:00:00Z",
  decidedAt: "2026-12-03T02:00:00Z",
};

function apiError(status: number, code: string, details?: Record<string, unknown>) {
  return new ApiError(status, code, { detail: "API wording", details });
}

function sourceFor(overrides: Partial<RecordsRequestsDataSource> = {}): RecordsRequestsDataSource {
  return {
    list: vi.fn(() => Promise.resolve([pending, issued])),
    decide: vi.fn((_id: string, input: RecordsDecisionInput) =>
      Promise.resolve({
        ...pending,
        state: input.decision === "ISSUE" ? ("ISSUED" as const) : ("REJECTED" as const),
        remarks: input.remarks ?? null,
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

function openPage(position: string, source: RecordsRequestsDataSource = sourceFor()) {
  signInDirectly();
  mockApi({
    "GET /admin/me": {
      status: 200,
      body: { ...me, position, college_id: "CCIS", department_id: "dept-1" },
    },
    "GET /users/me": { status: 200, body: { full_name: "Admin User", email: me.email } },
    "POST /auth/admin/logout": { status: 204 },
  });
  const router = createPortalRouter({
    config: account,
    signIn: () => <p>Sign in</p>,
    dashboard: () => <p>Dashboard</p>,
    history: createMemoryHistory({ initialEntries: ["/records-requests"] }),
    extraRoutes: (root) => [
      createRoute({
        getParentRoute: () => root,
        path: "/records-requests",
        component: () => <RecordsRequestsPage dataSource={source} />,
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
const issueButton = (student = "Juan Dela Cruz") =>
  screen.queryByRole("button", { name: `Issue records request of ${student}` });
const rejectButton = (student = "Juan Dela Cruz") =>
  screen.queryByRole("button", { name: `Reject records request of ${student}` });

async function openDecision(view: ReturnType<typeof openPage>, verb: "Issue" | "Reject") {
  await table();
  await view.user.click(
    screen.getByRole("button", { name: `${verb} records request of Juan Dela Cruz` }),
  );
  return screen.findByRole("dialog", {
    name: verb === "Issue" ? "Issue document" : "Reject request",
  });
}

async function expectNoAxeViolations() {
  const results = await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } });
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

describe("Records requests page by role (US-FORM-005)", () => {
  it("AC-FORM-005.7: as Registrar, shows Issue and Reject on pending requests only", async () => {
    openPage("registrar");
    await table();
    expect(screen.getByText(/from every college/)).toBeInTheDocument();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Juan Dela Cruz");
    expect(rows[1]).toHaveTextContent("Official transcript of records");
    expect(rows[1]).toHaveTextContent("Graduate school application");
    expect(rows[1]).toHaveTextContent("Pending clearance");
    expect(rows[2]).toHaveTextContent("Certificate of Honorable Dismissal");
    expect(issueButton()).toBeEnabled();
    expect(rejectButton()).toBeEnabled();
    expect(issueButton("Maria Clara")).toBeNull();
    expect(rejectButton("Maria Clara")).toBeNull();
  });

  it.each([
    ["dean", /in your college/],
    ["chairperson", /in your department/],
  ])("AC-FORM-005.7: as %s, read only with no Issue or Reject buttons", async (position, scope) => {
    const view = openPage(position);
    await table();
    expect(screen.getByText(scope)).toBeInTheDocument();
    expect(issueButton()).toBeNull();
    expect(rejectButton()).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Decision" })).toBeNull();
    expect(view.source.list).toHaveBeenCalledTimes(1);
  });

  it("AC-FORM-005.7: never filters the API's rows by role", async () => {
    openPage(
      "chairperson",
      sourceFor({ list: vi.fn(() => Promise.resolve([{ ...issued, college: "COE" }])) }),
    );
    await table();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
  });

  it("shows each state as an icon and text, never color alone", async () => {
    openPage("dean");
    await table();
    const state = screen.getByText("Issued").closest("span")!;
    expect(state.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

  it.each(["finance"])(
    "AC-FORM-005.7: opened directly by %s, says the page is not available and loads nothing",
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
      "registrar",
      sourceFor({ list: vi.fn(() => Promise.reject(apiError(403, "AUTH_INSUFFICIENT_ROLE"))) }),
    );
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
  });

  it.each([
    ["chairperson", true],
    ["dean", true],
    ["registrar", true],
    ["finance", false],
  ])("nav: %s sees the Records requests link under Academics: %s", async (position, shown) => {
    const view = openPage(position);
    await screen.findByRole("heading", { name: "Records requests" });
    await view.user.click(screen.getAllByRole("button", { name: "Academics" })[0]!);
    if (shown) {
      expect(await screen.findByRole("link", { name: "Records requests" })).toHaveAttribute(
        "href",
        "/records-requests",
      );
    } else {
      await waitFor(() =>
        expect(screen.queryByRole("link", { name: "Records requests" })).toBeNull(),
      );
    }
  });
});

describe("Registrar decisions (US-FORM-005)", () => {
  it("AC-FORM-005.3: issues a cleared request and shows the new state", async () => {
    const view = openPage("registrar");
    const dialog = await openDecision(view, "Issue");
    await view.user.click(within(dialog).getByRole("button", { name: "Issue document" }));
    expect(
      await screen.findByText("Document issued. The student can download it now."),
    ).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(pending.requestId, { decision: "ISSUE" });
  });

  it("AC-FORM-005.2: 409 RECORDS_CLEARANCE_INCOMPLETE shows the open holds in the row", async () => {
    const view = openPage(
      "registrar",
      sourceFor({
        decide: vi.fn(() =>
          Promise.reject(
            apiError(409, "RECORDS_CLEARANCE_INCOMPLETE", {
              holds: [
                {
                  type: "FINANCIAL",
                  office: "Cashier",
                  description: "Unpaid tuition",
                  amountOutstanding: "1500.00",
                  currency: "PHP",
                },
                { type: "DISCIPLINARY", office: "OSS", description: "Pending case" },
              ],
            }),
          ),
        ),
      }),
    );
    const dialog = await openDecision(view, "Issue");
    await view.user.click(within(dialog).getByRole("button", { name: "Issue document" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const row = within(screen.getByRole("table")).getAllByRole("row")[1]!;
    expect(row).toHaveTextContent("Not cleared. Open holds:");
    expect(row).toHaveTextContent("Cashier: Unpaid tuition (PHP 1,500.00 outstanding)");
    expect(row).toHaveTextContent("OSS: Pending case");
    expect(row).toHaveTextContent("Pending clearance");
  });

  it("AC-FORM-005.5: Reject without remarks asks: Give a reason., and sends nothing", async () => {
    const view = openPage("registrar");
    const dialog = await openDecision(view, "Reject");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give a reason.");
    expect(view.source.decide).not.toHaveBeenCalled();
  });

  it("AC-FORM-005.5: rejects with remarks", async () => {
    const view = openPage("registrar");
    const dialog = await openDecision(view, "Reject");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), " Unclear. ");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(await screen.findByText("Request rejected.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(pending.requestId, {
      decision: "REJECT",
      remarks: "Unclear.",
    });
  });

  it("AC-FORM-005.5: 422 DECISION_REMARKS_REQUIRED shows: Give a reason.", async () => {
    const view = openPage(
      "registrar",
      sourceFor({
        decide: vi.fn(() => Promise.reject(apiError(422, "DECISION_REMARKS_REQUIRED"))),
      }),
    );
    const dialog = await openDecision(view, "Reject");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "No.");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give a reason.");
  });

  it("409 REQUEST_ALREADY_DECIDED reloads the row with: Already decided.", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce([pending])
      .mockResolvedValue([{ ...pending, state: "REJECTED", remarks: "Done elsewhere." }]);
    const view = openPage(
      "registrar",
      sourceFor({
        list,
        decide: vi.fn(() => Promise.reject(apiError(409, "REQUEST_ALREADY_DECIDED"))),
      }),
    );
    const dialog = await openDecision(view, "Issue");
    await view.user.click(within(dialog).getByRole("button", { name: "Issue document" }));
    expect(await screen.findByText("Already decided.")).toBeInTheDocument();
    expect(await screen.findByText("Rejected")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(issueButton()).toBeNull();
  });

  it("503 RECORDS_DOCUMENT_UNAVAILABLE keeps the dialog open with the API's message", async () => {
    const view = openPage(
      "registrar",
      sourceFor({
        decide: vi.fn(() => Promise.reject(apiError(503, "RECORDS_DOCUMENT_UNAVAILABLE"))),
      }),
    );
    const dialog = await openDecision(view, "Issue");
    await view.user.click(within(dialog).getByRole("button", { name: "Issue document" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });

  it("AC-FORM-005.7: 404 RESOURCE_NOT_FOUND removes the row", async () => {
    const view = openPage(
      "registrar",
      sourceFor({ decide: vi.fn(() => Promise.reject(apiError(404, "RESOURCE_NOT_FOUND"))) }),
    );
    const dialog = await openDecision(view, "Issue");
    await view.user.click(within(dialog).getByRole("button", { name: "Issue document" }));
    await waitFor(() => expect(screen.queryByText("Juan Dela Cruz")).toBeNull());
    expect(
      screen.getByText("That request is no longer available to you, so it was removed."),
    ).toBeInTheDocument();
  });
});

describe("Records requests loading, empty, and error", () => {
  it("shows a loading message", async () => {
    openPage(
      "registrar",
      sourceFor({ list: vi.fn(() => new Promise<AdminRecordsRequest[]>(() => {})) }),
    );
    expect(await screen.findByText("Loading records requests…")).toBeInTheDocument();
  });

  it("says when there are no requests", async () => {
    openPage("registrar", sourceFor({ list: vi.fn(() => Promise.resolve([])) }));
    expect(await screen.findByText("No records requests to show.")).toBeInTheDocument();
  });

  it("offers Retry on an error, and recovers", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(apiError(500, "INTERNAL_ERROR"))
      .mockResolvedValue([pending]);
    const view = openPage("registrar", sourceFor({ list }));
    expect(await screen.findByText(/We couldn't load the records requests\./)).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Juan Dela Cruz")).toBeInTheDocument();
  });
});

describe("Records requests accessibility", () => {
  it("lets the Registrar reject with the keyboard alone", async () => {
    const view = openPage("registrar");
    await table();
    rejectButton()!.focus();
    await view.user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Reject request" });
    const remarks = within(dialog).getByLabelText("Remarks (required)");
    await waitFor(() => expect(remarks).toHaveFocus());
    await view.user.keyboard("Purpose is unclear.");
    await view.user.tab();
    await view.user.tab();
    expect(within(dialog).getByRole("button", { name: "Reject request" })).toHaveFocus();
    await view.user.keyboard("{Enter}");
    expect(await screen.findByText("Request rejected.")).toBeInTheDocument();
  });

  it.each(["registrar", "dean", "chairperson"])(
    "AC-FORM-005.7: works at 320px and has no axe violations as %s",
    async (position) => {
      vi.stubGlobal("innerWidth", 320);
      window.dispatchEvent(new Event("resize"));
      openPage(position);
      await table();
      const region = screen.getByRole("region", { name: "Records requests table" });
      expect(region).toHaveClass("overflow-x-auto");
      expect(region).toHaveAttribute("tabindex", "0");
      await expectNoAxeViolations();
    },
  );

  it("has no axe violations with the Registrar's dialog open", async () => {
    const view = openPage("registrar");
    await openDecision(view, "Reject");
    await expectNoAxeViolations();
  });
});
