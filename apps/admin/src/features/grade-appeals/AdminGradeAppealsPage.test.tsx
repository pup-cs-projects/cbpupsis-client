import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type { GradeAppealDecision, GradeAppealReview } from "@cbpupsis/shared/forms/grade-appeals";
import type { GradeAppealReviewSource } from "@cbpupsis/ui/grade-appeals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import { AdminGradeAppealsPage } from "./AdminGradeAppealsPage";

const pending: GradeAppealReview = {
  appealId: "50000000-0000-4000-8000-000000000001",
  sectionId: "section-1",
  academicTermId: "term-1",
  courseCode: "COMP 016",
  courseTitle: "Web Development",
  sectionName: "BSCS 2-1",
  postedMark: "3.00",
  reason: "My final project was not counted.",
  status: "PENDING_CHAIR",
  remarks: null,
  decidedAt: null,
  escalatedAt: "2026-07-15T02:00:00Z",
  filedAt: "2026-07-01T02:00:00Z",
  evidenceContentType: "image/png",
  evidenceSize: 2048,
  correctionOfEntryRequired: false,
  studentId: "student-1",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  department: "Computer Science",
  college: "CCIS",
};
const approved: GradeAppealReview = {
  ...pending,
  appealId: "50000000-0000-4000-8000-000000000002",
  studentName: "Maria Clara",
  status: "APPROVED",
  remarks: "Project grade was missing.",
  decidedAt: "2026-07-20T02:00:00Z",
  correctionOfEntryRequired: true,
};

function apiError(status: number, code: string) {
  return new ApiError(status, code, { detail: "API wording" });
}

function sourceFor(overrides: Partial<GradeAppealReviewSource> = {}): GradeAppealReviewSource {
  return {
    list: vi.fn(() =>
      Promise.resolve({ items: [pending, approved], total: 2, limit: 20, offset: 0 }),
    ),
    decide: vi.fn((_id: string, input: GradeAppealDecision) =>
      Promise.resolve({
        ...pending,
        status: input.decision === "APPROVE" ? ("APPROVED" as const) : ("REJECTED" as const),
        remarks: input.remarks ?? null,
        notice: null,
      }),
    ),
    evidence: vi.fn(() => Promise.resolve(new Blob(["x"]))),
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

function openPage(position: string, source: GradeAppealReviewSource = sourceFor()) {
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
    history: createMemoryHistory({ initialEntries: ["/grade-appeals"] }),
    extraRoutes: (root) => [
      createRoute({
        getParentRoute: () => root,
        path: "/grade-appeals",
        component: () => <AdminGradeAppealsPage dataSource={source} />,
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
const approveButton = () =>
  screen.queryByRole("button", { name: "Approve appeal of Juan Dela Cruz" });
const rejectButton = () =>
  screen.queryByRole("button", { name: "Reject appeal of Juan Dela Cruz" });

async function openDecision(view: ReturnType<typeof openPage>, decision: "Approve" | "Reject") {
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

describe("Grade appeals page by role (US-FORM-002)", () => {
  it("AC-FORM-002.7, AC-FORM-002.9: as Chair, lists the API's appeals with Approve and Reject on Pending Chair", async () => {
    const view = openPage("chairperson");
    await table();
    expect(screen.getByText(/your department's courses/)).toBeInTheDocument();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Juan Dela Cruz");
    expect(rows[1]).toHaveTextContent("COMP 016 Web Development");
    expect(rows[1]).toHaveTextContent("3.00");
    expect(rows[1]).toHaveTextContent("PNG image, 2 KB");
    expect(rows[1]).toHaveTextContent("Pending chair");
    expect(approveButton()).toBeEnabled();
    expect(rejectButton()).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Approve appeal of Maria Clara" })).toBeNull();
    expect(view.source.list).toHaveBeenCalledTimes(1);
    await expectNoAxeViolations();
  });

  it("AC-FORM-002.7: as Dean, lists the appeals read only", async () => {
    openPage("dean");
    await table();
    expect(screen.getByText(/your college's courses/)).toBeInTheDocument();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
    expect(approveButton()).toBeNull();
    expect(rejectButton()).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Decision" })).toBeNull();
    await expectNoAxeViolations();
  });

  it("AC-FORM-002.7: as Registrar, lists every appeal the API returns, read only", async () => {
    openPage("registrar");
    await table();
    expect(screen.getByText(/every college/)).toBeInTheDocument();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
    expect(approveButton()).toBeNull();
    expect(rejectButton()).toBeNull();
  });

  it("never filters the API's rows by role", async () => {
    openPage(
      "chairperson",
      sourceFor({
        list: vi.fn(() =>
          Promise.resolve({
            items: [{ ...approved, college: "COE" }],
            total: 1,
            limit: 20,
            offset: 0,
          }),
        ),
      }),
    );
    await table();
    expect(screen.getByText("Maria Clara")).toBeInTheDocument();
  });

  it("opened directly by finance, says the page is not available and loads nothing", async () => {
    const view = openPage("finance");
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
    expect(view.source.list).not.toHaveBeenCalled();
  });

  it("treats a 403 from the list as not available to the role", async () => {
    openPage(
      "dean",
      sourceFor({ list: vi.fn(() => Promise.reject(apiError(403, "AUTH_INSUFFICIENT_ROLE"))) }),
    );
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
  });

  it("shows an empty message, never a blank table", async () => {
    openPage(
      "registrar",
      sourceFor({
        list: vi.fn(() => Promise.resolve({ items: [], total: 0, limit: 20, offset: 0 })),
      }),
    );
    expect(await screen.findByText("No escalated grade appeals to show.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows loading, and an error with Retry", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(apiError(500, "INTERNAL"))
      .mockResolvedValueOnce({ items: [pending], total: 1, limit: 20, offset: 0 });
    const view = openPage("registrar", sourceFor({ list }));
    expect(await screen.findByText(/couldn't load the grade appeals/)).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await table()).toBeInTheDocument();
  });

  it.each([
    ["chairperson", true],
    ["dean", true],
    ["registrar", true],
    ["finance", false],
  ])("nav: %s sees the Grade appeals link under Academics: %s", async (position, shown) => {
    const view = openPage(position);
    await screen.findByRole("heading", { level: 1, name: "Grade appeals" });
    await view.user.click(screen.getAllByRole("button", { name: "Academics" })[0]!);
    if (shown) {
      expect(await screen.findByRole("link", { name: "Grade appeals" })).toHaveAttribute(
        "href",
        "/grade-appeals",
      );
    } else {
      await waitFor(() => expect(screen.queryByRole("link", { name: "Grade appeals" })).toBeNull());
    }
  });
});

describe("Chair decisions (US-FORM-002)", () => {
  it("AC-FORM-002.9: rejects with remarks", async () => {
    const view = openPage("chairperson");
    const dialog = await openDecision(view, "Reject");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "Grades verified.");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject appeal" }));
    expect(await screen.findByText("Appeal rejected.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(pending.appealId, {
      decision: "REJECT",
      remarks: "Grades verified.",
    });
  });

  it("AC-FORM-002.9: a reject with no remarks cannot be sent", async () => {
    const view = openPage("chairperson");
    const dialog = await openDecision(view, "Reject");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject appeal" }));
    expect(within(dialog).getByText("Give remarks to reject this appeal.")).toBeVisible();
    expect(view.source.decide).not.toHaveBeenCalled();
  });

  it("AC-FORM-002.9: approves and shows the new status", async () => {
    const view = openPage("chairperson");
    const dialog = await openDecision(view, "Approve");
    await view.user.click(within(dialog).getByRole("button", { name: "Approve appeal" }));
    expect(await screen.findByText("Appeal approved.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(pending.appealId, { decision: "APPROVE" });
  });

  it("a 409 REQUEST_ALREADY_DECIDED marks the row and reloads", async () => {
    const view = openPage(
      "chairperson",
      sourceFor({ decide: vi.fn(() => Promise.reject(apiError(409, "REQUEST_ALREADY_DECIDED"))) }),
    );
    const dialog = await openDecision(view, "Approve");
    await view.user.click(within(dialog).getByRole("button", { name: "Approve appeal" }));
    expect(await screen.findByText("Already decided.")).toBeInTheDocument();
    await waitFor(() => expect(view.source.list).toHaveBeenCalledTimes(2));
  });

  it("a 403 on deciding says the page is not available", async () => {
    const view = openPage(
      "chairperson",
      sourceFor({ decide: vi.fn(() => Promise.reject(apiError(403, "AUTH_INSUFFICIENT_ROLE"))) }),
    );
    const dialog = await openDecision(view, "Approve");
    await view.user.click(within(dialog).getByRole("button", { name: "Approve appeal" }));
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
  });

  it.each(["chairperson", "dean", "registrar"])(
    "lets the %s download the evidence of an appeal in scope",
    async (position) => {
      Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
      const saved: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push(this.download);
      });
      const source = sourceFor();
      openPage(position, source);

      await userEvent.click(
        await screen.findByRole("button", { name: "Download evidence of Maria Clara" }),
      );

      await waitFor(() => expect(saved).toEqual(["grade-appeal-evidence.png"]));
      expect(source.evidence).toHaveBeenCalledWith(approved.appealId);
    },
  );

  it("says when the evidence is not available", async () => {
    openPage(
      "chairperson",
      sourceFor({ evidence: vi.fn(() => Promise.reject(apiError(404, "RESOURCE_NOT_FOUND"))) }),
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Download evidence of Juan Dela Cruz" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("This file is not available.");
  });
});
