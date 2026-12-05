import { mockApi } from "@cbpupsis/account/testing";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const RESULTS_ROUTE = "GET /admin/evaluation-results";
const NOT_AVAILABLE = "This page is not available to your role.";

const shown = {
  sectionId: "section-1",
  sectionName: "BSCS 3-1",
  academicTermId: "term-1",
  courseCode: "COMP 016",
  courseTitle: "Web Development",
  instructorName: "AJ San Luis",
  responseCount: 6,
  minimumResponses: 5,
  insufficientResponses: false,
  questions: [
    {
      questionId: "commitment",
      text: "Commitment: comes to class prepared and on time.",
      counts: { "1": 0, "2": 0, "3": 1, "4": 2, "5": 3 },
      average: 4.3333,
    },
  ],
  comments: ["Clear lessons and fair grading."],
};

const tooFew = {
  ...shown,
  sectionId: "section-2",
  sectionName: "BSCS 3-2",
  courseCode: "COMP 018",
  courseTitle: "Database Administration",
  instructorName: "Maria Santos",
  responseCount: 2,
  insufficientResponses: true,
  questions: [],
  comments: [],
};

function page(items: unknown[]) {
  return { status: 200, body: { items, total: items.length, limit: 20, offset: 0 } };
}

function openAs(position: string, results: Parameters<typeof mockApi>[0][string] = page([shown])) {
  signInDirectly();
  const api = mockApi({
    "GET /admin/me": {
      status: 200,
      body: { ...me, position, college_id: "college-1", department_id: "dept-1" },
    },
    "GET /users/me": { status: 200, body: { full_name: "Admin User", email: me.email } },
    "POST /auth/admin/logout": { status: 204 },
    [RESULTS_ROUTE]: results,
  });
  renderApp("/evaluation-results");
  return { api, user: userEvent.setup() };
}

/** The sidebar's Reports group, opened. */
async function reportsMenu(user: ReturnType<typeof userEvent.setup>) {
  const reports = screen.getAllByRole("button", { name: "Reports" })[0]!;
  if (reports.getAttribute("aria-expanded") !== "true") await user.click(reports);
  return screen.getAllByRole("navigation", { name: "Admin modules" })[0]!;
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(async () => {
  cleanup();
  await session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("admin EvaluationResultsPage (US-FORM-001)", () => {
  it("AC-FORM-001.5: as Chair, shows department results with totals and comments, and the nav item", async () => {
    const { api, user } = openAs("chairperson");
    expect(await screen.findByText(/Sections in your department/)).toBeInTheDocument();
    const article = (await screen.findByRole("heading", { name: "COMP 016 · BSCS 3-1" })).closest(
      "article",
    ) as HTMLElement;
    expect(within(article).getByText("Instructor: AJ San Luis")).toBeInTheDocument();
    expect(within(article).getByText("6 responses")).toBeInTheDocument();

    await user.click(within(article).getByText(/Show results/));
    expect(within(article).getByText("4.33")).toBeInTheDocument();
    expect(within(article).getByText("5 Outstanding").nextElementSibling).toHaveTextContent("3");
    expect(within(article).getByText("Clear lessons and fair grading.")).toBeInTheDocument();
    // The page shows what the API returns: it sends no role filter of its own.
    expect(api.called(RESULTS_ROUTE)).toHaveLength(1);

    const nav = await reportsMenu(user);
    expect(within(nav).getByRole("link", { name: "Evaluation results" })).toHaveAttribute(
      "href",
      "/evaluation-results",
    );
  });

  it("AC-FORM-001.8: as Dean, shows college results and too few responses without ratings or comments", async () => {
    const { user } = openAs("dean", page([tooFew]));
    expect(await screen.findByText(/Sections in your college/)).toBeInTheDocument();
    const article = (await screen.findByRole("heading", { name: "COMP 018 · BSCS 3-2" })).closest(
      "article",
    ) as HTMLElement;
    expect(within(article).getByText("Too few responses to show.")).toBeInTheDocument();
    expect(within(article).queryByText(/Show results/)).not.toBeInTheDocument();
    expect(within(article).queryByText(/average/)).not.toBeInTheDocument();

    const nav = await reportsMenu(user);
    expect(within(nav).getByRole("link", { name: "Evaluation results" })).toBeInTheDocument();
  });

  it("AC-FORM-001.5: as Registrar, the page is not available and loads no results", async () => {
    const { api, user } = openAs("registrar");
    expect(await screen.findByText(NOT_AVAILABLE)).toBeInTheDocument();
    expect(api.called(RESULTS_ROUTE)).toHaveLength(0);
    const nav = await reportsMenu(user);
    expect(within(nav).queryByText("Evaluation results")).not.toBeInTheDocument();
  });

  it("AC-FORM-001.5: as Finance, the page is not available and the nav item is hidden", async () => {
    const { api, user } = openAs("finance");
    expect(await screen.findByText(NOT_AVAILABLE)).toBeInTheDocument();
    expect(api.called(RESULTS_ROUTE)).toHaveLength(0);
    const nav = await reportsMenu(user);
    expect(within(nav).queryByText("Evaluation results")).not.toBeInTheDocument();
  });

  it("AC-FORM-001.5: a 403 from the API says the page is not available to the role", async () => {
    openAs("chairperson", {
      status: 403,
      body: { code: "AUTH_INSUFFICIENT_ROLE", message: "Insufficient role." },
    });
    expect(await screen.findByText(NOT_AVAILABLE)).toBeInTheDocument();
  });

  it("AC-FORM-001.5: shows a loading message while results load", async () => {
    openAs("dean", "pending");
    expect(await screen.findByText("Loading evaluation results…")).toBeInTheDocument();
  });

  it("AC-FORM-001.5: says so when no results are in scope", async () => {
    openAs("dean", page([]));
    expect(
      await screen.findByText("No evaluation results in your scope yet."),
    ).toBeInTheDocument();
  });

  it("AC-FORM-001.5: shows an error with a Retry button that loads the results again", async () => {
    const { user } = openAs("chairperson", [
      { status: 500, body: { code: "INTERNAL_ERROR", message: "Something went wrong." } },
      page([shown]),
    ]);
    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "COMP 016 · BSCS 3-1" })).toBeInTheDocument();
  });

  it.each([
    ["chairperson", page([shown, tooFew])],
    ["registrar", page([])],
  ] as const)("has no axe violations as %s", async (position, results) => {
    const { user } = openAs(position, results);
    if (position === "registrar") {
      await screen.findByText(NOT_AVAILABLE);
    } else {
      await screen.findByRole("heading", { name: "COMP 016 · BSCS 3-1" });
      await user.click(screen.getByText(/Show results/));
    }
    expect(
      (await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } }))
        .violations,
    ).toEqual([]);
  });
});
