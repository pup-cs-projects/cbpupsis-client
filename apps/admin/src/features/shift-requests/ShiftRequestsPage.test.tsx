import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type {
  ShiftRequest,
  ShiftRequestDecisionInput,
} from "@cbpupsis/shared/forms/shift-requests";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import type { ShiftRequestsDataSource } from "./dataSource";
import { ShiftRequestsPage } from "./ShiftRequestsPage";

/** Leaving CCIS for CAF, waiting for the CCIS Dean to release it. */
const leaving: ShiftRequest = {
  requestId: "50000000-0000-4000-8000-000000000001",
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  currentProgramCode: "BSCS",
  currentProgramName: "Bachelor of Science in Computer Science",
  currentCollege: "CCIS",
  targetProgramCode: "BSA",
  targetProgramName: "Bachelor of Science in Accountancy",
  targetCollege: "CAF",
  reason: "I want to become a CPA.",
  state: "PENDING_RELEASE",
  remarks: null,
  rejectedStep: null,
  createdAt: "2026-12-01T02:00:00Z",
};
/** Entering CCIS from COE, released and waiting for the CCIS Dean to accept it. */
const entering: ShiftRequest = {
  ...leaving,
  requestId: "50000000-0000-4000-8000-000000000002",
  studentNumber: "2022-00111-MN-0",
  studentName: "Maria Clara",
  currentProgramCode: "BSCE",
  currentProgramName: "Bachelor of Science in Civil Engineering",
  currentCollege: "COE",
  targetProgramCode: "BSIT",
  targetProgramName: "Bachelor of Science in Information Technology",
  targetCollege: "CCIS",
  state: "PENDING_ACCEPTANCE",
  remarks: "Released.",
};
/** Accepted by both Deans, waiting for the Registrar. */
const accepted: ShiftRequest = {
  ...leaving,
  requestId: "50000000-0000-4000-8000-000000000003",
  studentNumber: "2020-00222-MN-0",
  studentName: "Pedro Penduko",
  state: "PENDING_REGISTRAR",
};
const rejected: ShiftRequest = {
  ...leaving,
  requestId: "50000000-0000-4000-8000-000000000004",
  studentNumber: "2020-00333-MN-0",
  studentName: "Ana Reyes",
  state: "REJECTED",
  rejectedStep: "PENDING_RELEASE",
  remarks: "Finish the current year first.",
};

function apiError(status: number, code: string) {
  return new ApiError(status, code, { detail: "API wording" });
}

function sourceFor(overrides: Partial<ShiftRequestsDataSource> = {}): ShiftRequestsDataSource {
  return {
    list: vi.fn(() => Promise.resolve([leaving, entering, accepted, rejected])),
    decide: vi.fn((id: string, input: ShiftRequestDecisionInput) => {
      const next = {
        RELEASE: "PENDING_ACCEPTANCE",
        ACCEPT: "PENDING_REGISTRAR",
        APPLY: "APPLIED",
        REJECT: "REJECTED",
      } as const;
      const row = [leaving, entering, accepted].find((item) => item.requestId === id)!;
      return Promise.resolve({
        ...row,
        state: next[input.decision],
        remarks: input.remarks ?? null,
      });
    }),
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

function openPage(
  position: string,
  source: ShiftRequestsDataSource = sourceFor(),
  collegeId: string | null = "CCIS",
) {
  signInDirectly();
  mockApi({
    "GET /admin/me": {
      status: 200,
      body: { ...me, position, college_id: collegeId, department_id: "dept-1" },
    },
    "GET /users/me": { status: 200, body: { full_name: "Admin User", email: me.email } },
    "POST /auth/admin/logout": { status: 204 },
  });
  const router = createPortalRouter({
    config: account,
    signIn: () => <p>Sign in</p>,
    dashboard: () => <p>Dashboard</p>,
    history: createMemoryHistory({ initialEntries: ["/shift-requests"] }),
    extraRoutes: (root) => [
      createRoute({
        getParentRoute: () => root,
        path: "/shift-requests",
        component: () => <ShiftRequestsPage dataSource={source} />,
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
const action = (verb: string, student: string) =>
  screen.queryByRole("button", { name: `${verb} shift request of ${student}` });
const ALL_VERBS = ["Release", "Accept", "Apply", "Reject"];
const STUDENTS = ["Juan Dela Cruz", "Maria Clara", "Pedro Penduko", "Ana Reyes"];

/** Every action button on the page, as "Verb student". */
function visibleActions(): string[] {
  return STUDENTS.flatMap((student) =>
    ALL_VERBS.filter((verb) => action(verb, student)).map((verb) => `${verb} ${student}`),
  );
}

async function openDecision(
  view: ReturnType<typeof openPage>,
  verb: string,
  student: string,
  title: string,
) {
  await table();
  await view.user.click(action(verb, student)!);
  return screen.findByRole("dialog", { name: title });
}

async function expectNoAxeViolations() {
  const results = await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } });
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

describe("Shift requests page by role (US-FORM-004)", () => {
  it("AC-FORM-004.7: each row shows student, both programs, step, and filed date", async () => {
    openPage("registrar");
    await table();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(rows[1]).toHaveTextContent("Juan Dela Cruz");
    expect(rows[1]).toHaveTextContent("2021-00456-MN-0");
    expect(rows[1]).toHaveTextContent("BSCS");
    expect(rows[1]).toHaveTextContent("BSA");
    expect(rows[1]).toHaveTextContent("Pending release");
    expect(rows[1]).toHaveTextContent("Dec 1, 2026");
    expect(rows[4]).toHaveTextContent("Rejected at release");
    expect(rows[4]).toHaveTextContent("Finish the current year first.");
  });

  it("AC-FORM-004.7: as Chair, read only with no Action column", async () => {
    const view = openPage("chairperson");
    await table();
    expect(screen.getByText(/in your department/)).toBeInTheDocument();
    expect(visibleActions()).toEqual([]);
    expect(screen.queryByRole("columnheader", { name: "Action" })).toBeNull();
    expect(view.source.list).toHaveBeenCalledTimes(1);
  });

  it("AC-FORM-004.3, AC-FORM-004.4, AC-FORM-004.7: as Dean, releases leaving and accepts entering requests only", async () => {
    openPage("dean");
    await table();
    expect(screen.getByText(/leaving or entering your college/)).toBeInTheDocument();
    expect(visibleActions()).toEqual([
      "Release Juan Dela Cruz",
      "Reject Juan Dela Cruz",
      "Accept Maria Clara",
      "Reject Maria Clara",
    ]);
  });

  it("AC-FORM-004.6: as the target college's Dean, shows no button on a request still pending release", async () => {
    openPage("dean", sourceFor({ list: vi.fn(() => Promise.resolve([leaving])) }), "CAF");
    await table();
    expect(visibleActions()).toEqual([]);
    expect(screen.getByText("None at your step")).toBeInTheDocument();
  });

  it("AC-FORM-004.5, AC-FORM-004.7: as Registrar, shows Apply on accepted requests only", async () => {
    openPage("registrar");
    await table();
    expect(screen.getByText(/from every college/)).toBeInTheDocument();
    expect(visibleActions()).toEqual(["Apply Pedro Penduko"]);
  });

  it("AC-FORM-004.7: never filters the API's rows by role", async () => {
    openPage(
      "chairperson",
      sourceFor({ list: vi.fn(() => Promise.resolve([{ ...entering, currentCollege: "CAL" }])) }),
    );
    await table();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
  });

  it("shows each step as an icon and text, never color alone", async () => {
    openPage("registrar");
    await table();
    const state = screen.getByText("Rejected at release", { exact: false }).closest("span")!;
    expect(state.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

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
  ])("nav: %s sees the Shift requests link under Academics: %s", async (position, shown) => {
    const view = openPage(position);
    await screen.findByRole("heading", { name: "Shift requests" });
    await view.user.click(screen.getAllByRole("button", { name: "Academics" })[0]!);
    if (shown) {
      expect(await screen.findByRole("link", { name: "Shift requests" })).toHaveAttribute(
        "href",
        "/shift-requests",
      );
    } else {
      await waitFor(() =>
        expect(screen.queryByRole("link", { name: "Shift requests" })).toBeNull(),
      );
    }
  });
});

describe("Shift request decisions (US-FORM-004)", () => {
  it("AC-FORM-004.3: the current college's Dean releases without remarks", async () => {
    const view = openPage("dean");
    const dialog = await openDecision(view, "Release", "Juan Dela Cruz", "Release request");
    expect(within(dialog).getByLabelText("Remarks (optional)")).toBeInTheDocument();
    await view.user.click(within(dialog).getByRole("button", { name: "Release request" }));
    expect(await screen.findByText("Request released to the target college.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(leaving.requestId, { decision: "RELEASE" });
  });

  it("AC-FORM-004.4: the target college's Dean accepts with remarks", async () => {
    const view = openPage("dean");
    const dialog = await openDecision(view, "Accept", "Maria Clara", "Accept request");
    await view.user.type(within(dialog).getByLabelText("Remarks (optional)"), " Slots open. ");
    await view.user.click(within(dialog).getByRole("button", { name: "Accept request" }));
    expect(
      await screen.findByText("Request accepted. It now waits for the Registrar."),
    ).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(entering.requestId, {
      decision: "ACCEPT",
      remarks: "Slots open.",
    });
  });

  it("AC-FORM-004.5: the Registrar applies an accepted request", async () => {
    const view = openPage("registrar");
    const dialog = await openDecision(view, "Apply", "Pedro Penduko", "Apply shift");
    await view.user.click(within(dialog).getByRole("button", { name: "Apply shift" }));
    expect(
      await screen.findByText("Shift applied. The program and curriculum change right away."),
    ).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(accepted.requestId, { decision: "APPLY" });
  });

  it("AC-FORM-004.3: Reject without remarks asks: Give a reason., and sends nothing", async () => {
    const view = openPage("dean");
    const dialog = await openDecision(view, "Reject", "Juan Dela Cruz", "Reject request");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give a reason.");
    expect(view.source.decide).not.toHaveBeenCalled();
  });

  it("AC-FORM-004.3: Reject with remarks ends the request", async () => {
    const view = openPage("dean");
    const dialog = await openDecision(view, "Reject", "Juan Dela Cruz", "Reject request");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "Finish first.");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(await screen.findByText("Request rejected.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(leaving.requestId, {
      decision: "REJECT",
      remarks: "Finish first.",
    });
  });

  it("422 DECISION_REMARKS_REQUIRED shows: Give a reason.", async () => {
    const view = openPage(
      "dean",
      sourceFor({
        decide: vi.fn(() => Promise.reject(apiError(422, "DECISION_REMARKS_REQUIRED"))),
      }),
    );
    const dialog = await openDecision(view, "Reject", "Juan Dela Cruz", "Reject request");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "No.");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject request" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give a reason.");
  });

  it("AC-FORM-004.6: 409 APPROVAL_OUT_OF_ORDER says: This request is not at your step.", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce([leaving])
      .mockResolvedValue([{ ...leaving, state: "PENDING_ACCEPTANCE" }]);
    const view = openPage(
      "dean",
      sourceFor({
        list,
        decide: vi.fn(() => Promise.reject(apiError(409, "APPROVAL_OUT_OF_ORDER"))),
      }),
    );
    const dialog = await openDecision(view, "Release", "Juan Dela Cruz", "Release request");
    await view.user.click(within(dialog).getByRole("button", { name: "Release request" }));
    expect(await screen.findByText("This request is not at your step.")).toBeInTheDocument();
    expect(await screen.findByText("Pending acceptance")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(action("Release", "Juan Dela Cruz")).toBeNull();
  });

  it("409 REQUEST_ALREADY_DECIDED reloads the row", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce([accepted])
      .mockResolvedValue([{ ...accepted, state: "APPLIED" }]);
    const view = openPage(
      "registrar",
      sourceFor({
        list,
        decide: vi.fn(() => Promise.reject(apiError(409, "REQUEST_ALREADY_DECIDED"))),
      }),
    );
    const dialog = await openDecision(view, "Apply", "Pedro Penduko", "Apply shift");
    await view.user.click(within(dialog).getByRole("button", { name: "Apply shift" }));
    expect(await screen.findByText("Already decided.")).toBeInTheDocument();
    expect(await screen.findByText("Applied")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(action("Apply", "Pedro Penduko")).toBeNull();
  });

  it("AC-FORM-004.7: 404 RESOURCE_NOT_FOUND removes the row", async () => {
    const view = openPage(
      "dean",
      sourceFor({ decide: vi.fn(() => Promise.reject(apiError(404, "RESOURCE_NOT_FOUND"))) }),
    );
    const dialog = await openDecision(view, "Release", "Juan Dela Cruz", "Release request");
    await view.user.click(within(dialog).getByRole("button", { name: "Release request" }));
    await waitFor(() => expect(screen.queryByText("Juan Dela Cruz")).toBeNull());
    expect(
      screen.getByText("That request is no longer available to you, so it was removed."),
    ).toBeInTheDocument();
  });
});

describe("Shift requests loading, empty, and error", () => {
  it("shows a loading message", async () => {
    openPage("registrar", sourceFor({ list: vi.fn(() => new Promise<ShiftRequest[]>(() => {})) }));
    expect(await screen.findByText("Loading shift requests…")).toBeInTheDocument();
  });

  it("says when there are no requests", async () => {
    openPage("registrar", sourceFor({ list: vi.fn(() => Promise.resolve([])) }));
    expect(await screen.findByText("No shift requests to show.")).toBeInTheDocument();
  });

  it("offers Retry on an error, and recovers", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(apiError(500, "INTERNAL_ERROR"))
      .mockResolvedValue([leaving]);
    const view = openPage("registrar", sourceFor({ list }));
    expect(await screen.findByText(/We couldn't load the shift requests\./)).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Juan Dela Cruz")).toBeInTheDocument();
  });
});

describe("Shift requests accessibility", () => {
  it("lets the Dean reject with the keyboard alone", async () => {
    const view = openPage("dean");
    await table();
    action("Reject", "Juan Dela Cruz")!.focus();
    await view.user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Reject request" });
    const remarks = within(dialog).getByLabelText("Remarks (required)");
    await waitFor(() => expect(remarks).toHaveFocus());
    await view.user.keyboard("Finish the current year first.");
    await view.user.tab();
    await view.user.tab();
    expect(within(dialog).getByRole("button", { name: "Reject request" })).toHaveFocus();
    await view.user.keyboard("{Enter}");
    expect(await screen.findByText("Request rejected.")).toBeInTheDocument();
  });

  it.each(["chairperson", "dean", "registrar"])(
    "AC-FORM-004.7: works at 320px and has no axe violations as %s",
    async (position) => {
      vi.stubGlobal("innerWidth", 320);
      window.dispatchEvent(new Event("resize"));
      openPage(position);
      await table();
      const region = screen.getByRole("region", { name: "Shift requests table" });
      expect(region).toHaveClass("overflow-x-auto");
      expect(region).toHaveAttribute("tabindex", "0");
      await expectNoAxeViolations();
    },
  );

  it("has no axe violations with a decision dialog open", async () => {
    const view = openPage("dean");
    await openDecision(view, "Reject", "Juan Dela Cruz", "Reject request");
    await expectNoAxeViolations();
  });
});
