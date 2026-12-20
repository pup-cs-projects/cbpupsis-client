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
import { FacultyGradeAppealsPage } from "./FacultyGradeAppealsPage";

const pending: GradeAppealReview = {
  appealId: "50000000-0000-4000-8000-000000000001",
  sectionId: "section-1",
  academicTermId: "term-1",
  courseCode: "COMP 016",
  courseTitle: "Web Development",
  sectionName: "BSCS 2-1",
  postedMark: "3.00",
  reason: "My final project was not counted.",
  status: "PENDING_FACULTY",
  remarks: null,
  decidedAt: null,
  escalatedAt: null,
  filedAt: "2026-07-01T02:00:00Z",
  evidenceContentType: "application/pdf",
  evidenceSize: 2048,
  correctionOfEntryRequired: false,
  studentId: "student-1",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  department: "Computer Science",
  college: "CCIS",
};
const escalated: GradeAppealReview = {
  ...pending,
  appealId: "50000000-0000-4000-8000-000000000002",
  studentName: "Maria Clara",
  status: "PENDING_CHAIR",
};
const NOTICE =
  "Approving a grade appeal does not change the mark. File a Correction of Entry for this student's grade to change it.";

function sourceFor(overrides: Partial<GradeAppealReviewSource> = {}): GradeAppealReviewSource {
  return {
    list: vi.fn(() =>
      Promise.resolve({ items: [pending, escalated], total: 2, limit: 20, offset: 0 }),
    ),
    decide: vi.fn((_id: string, input: GradeAppealDecision) =>
      Promise.resolve({
        ...pending,
        status: input.decision === "APPROVE" ? ("APPROVED" as const) : ("REJECTED" as const),
        remarks: input.remarks ?? null,
        notice: input.decision === "APPROVE" ? NOTICE : null,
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

function openPage(source: GradeAppealReviewSource = sourceFor()) {
  signInDirectly();
  mockApi({
    "GET /auth/faculty/me": { status: 200, body: me },
    "GET /users/me": { status: 200, body: { full_name: "Prof. Maria Santos", email: me.email } },
    "POST /auth/faculty/logout": { status: 204 },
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
        component: () => <FacultyGradeAppealsPage dataSource={source} />,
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

describe("FacultyGradeAppealsPage (US-FORM-002)", () => {
  it("AC-FORM-002.6: lists student, course, mark, reason, and file, with Approve and Reject", async () => {
    const view = openPage();
    await table();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Juan Dela Cruz");
    expect(rows[1]).toHaveTextContent("COMP 016 Web Development");
    expect(rows[1]).toHaveTextContent("3.00");
    expect(rows[1]).toHaveTextContent("My final project was not counted.");
    expect(rows[1]).toHaveTextContent("PDF, 2 KB");
    expect(rows[1]).toHaveTextContent("Pending faculty");
    expect(screen.getByRole("button", { name: "Approve appeal of Juan Dela Cruz" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reject appeal of Juan Dela Cruz" })).toBeEnabled();
    // An escalated appeal is the Chair's now: no buttons for the faculty member.
    expect(screen.queryByRole("button", { name: "Approve appeal of Maria Clara" })).toBeNull();
    expect(view.source.list).toHaveBeenCalledWith({ limit: 20, offset: 0 }, expect.anything());
    await expectNoAxeViolations();
  });

  it("downloads an appeal's evidence, busy meanwhile and keeping focus", async () => {
    const saved: string[] = [];
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    let finish = (_file: Blob) => {};
    const evidence = vi.fn(() => new Promise<Blob>((resolve) => (finish = resolve)));
    const view = openPage(sourceFor({ evidence }));
    await table();

    screen.getByRole("button", { name: "Download evidence of Juan Dela Cruz" }).focus();
    await view.user.keyboard("{Enter}");
    const busy = screen.getByRole("button", { name: "Downloading evidence of Juan Dela Cruz" });
    expect(busy).toHaveFocus();
    await view.user.keyboard("{Enter}");
    expect(evidence).toHaveBeenCalledTimes(1);
    finish(new Blob(["x"], { type: "application/pdf" }));

    await waitFor(() => expect(saved).toEqual(["grade-appeal-evidence.pdf"]));
    expect(evidence).toHaveBeenCalledWith(pending.appealId);
  });

  it("says why evidence did not download, and lets the reviewer try again", async () => {
    const evidence = vi.fn(() => Promise.reject(new ApiError(0, "NETWORK_ERROR")));
    const view = openPage(sourceFor({ evidence }));
    await table();
    const button = screen.getByRole("button", { name: "Download evidence of Juan Dela Cruz" });
    await view.user.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't download the file/);
    expect(button).not.toHaveAttribute("aria-disabled");
    await expectNoAxeViolations();
  });

  it("AC-FORM-002.6: a reject with no remarks cannot be sent", async () => {
    const view = openPage();
    const dialog = await openDecision(view, "Reject");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject appeal" }));
    expect(within(dialog).getByText("Give remarks to reject this appeal.")).toBeVisible();
    expect(view.source.decide).not.toHaveBeenCalled();
  });

  it("AC-FORM-002.6: a reject with remarks is sent", async () => {
    const view = openPage();
    const dialog = await openDecision(view, "Reject");
    await view.user.type(within(dialog).getByLabelText("Remarks (required)"), "Grades verified.");
    await view.user.click(within(dialog).getByRole("button", { name: "Reject appeal" }));
    expect(await screen.findByText("Appeal rejected.")).toBeInTheDocument();
    expect(view.source.decide).toHaveBeenCalledWith(pending.appealId, {
      decision: "REJECT",
      remarks: "Grades verified.",
    });
  });

  it("AC-FORM-002.8: an approval shows the API's Correction of Entry notice and a link", async () => {
    const view = openPage();
    const dialog = await openDecision(view, "Approve");
    await view.user.click(within(dialog).getByRole("button", { name: "Approve appeal" }));
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "File a Correction of Entry" })).toHaveAttribute(
      "href",
      "/grade-corrections",
    );
    expect(view.source.decide).toHaveBeenCalledWith(pending.appealId, { decision: "APPROVE" });
    await expectNoAxeViolations();
  });

  it("a 409 REQUEST_ALREADY_DECIDED marks the row and reloads", async () => {
    const view = openPage(
      sourceFor({
        decide: vi.fn(() =>
          Promise.reject(new ApiError(409, "REQUEST_ALREADY_DECIDED", { detail: "Decided." })),
        ),
      }),
    );
    const dialog = await openDecision(view, "Approve");
    await view.user.click(within(dialog).getByRole("button", { name: "Approve appeal" }));
    expect(await screen.findByText("Already decided.")).toBeInTheDocument();
    await waitFor(() => expect(view.source.list).toHaveBeenCalledTimes(2));
  });

  it("a 422 DECISION_REMARKS_REQUIRED shows next to the remarks", async () => {
    const view = openPage(
      sourceFor({
        decide: vi.fn(() =>
          Promise.reject(new ApiError(422, "DECISION_REMARKS_REQUIRED", { detail: "Remarks." })),
        ),
      }),
    );
    const dialog = await openDecision(view, "Approve");
    await view.user.click(within(dialog).getByRole("button", { name: "Approve appeal" }));
    expect(await within(dialog).findByText("Give remarks to reject this appeal.")).toBeVisible();
  });

  it("shows an error with Retry", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(500, "INTERNAL", { detail: "Server error." }))
      .mockResolvedValueOnce({ items: [pending], total: 1, limit: 20, offset: 0 });
    const view = openPage(sourceFor({ list }));
    expect(await screen.findByText(/couldn't load the grade appeals/)).toBeInTheDocument();
    await view.user.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await table()).toBeInTheDocument();
  });

  it("shows a loading message", async () => {
    openPage(sourceFor({ list: vi.fn(() => new Promise<never>(() => {})) }));
    expect(await screen.findByText("Loading grade appeals…")).toBeInTheDocument();
  });

  it("shows a message when there are no appeals", async () => {
    openPage(
      sourceFor({
        list: vi.fn(() => Promise.resolve({ items: [], total: 0, limit: 20, offset: 0 })),
      }),
    );
    expect(await screen.findByText("No grade appeals on your sections.")).toBeInTheDocument();
  });

  it("pages through more than one page", async () => {
    const list = vi.fn((query: { offset?: number }) =>
      Promise.resolve({
        items: [query.offset ? escalated : pending],
        total: 25,
        limit: 20,
        offset: query.offset ?? 0,
      }),
    );
    const view = openPage(sourceFor({ list }));
    await table();
    await view.user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Maria Clara")).toBeInTheDocument();
    expect(list).toHaveBeenLastCalledWith({ limit: 20, offset: 20 }, expect.anything());
  });
});
