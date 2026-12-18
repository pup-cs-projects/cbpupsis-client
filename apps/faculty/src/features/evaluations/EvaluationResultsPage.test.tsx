import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { session } from "../../lib/auth";
import { renderFaculty } from "../../test/renderFaculty";

const ROUTE = "GET /faculty/sections/section-1/evaluation-results";

const shown = {
  sectionId: "section-1",
  sectionName: "BSCS 2-1",
  academicTermId: "term-1",
  courseCode: "COMP 016",
  courseTitle: "Web Development",
  instructorName: "Prof. Maria Santos",
  responseCount: 6,
  minimumResponses: 5,
  insufficientResponses: false,
  questions: [
    {
      questionId: "commitment",
      text: "Commitment: comes to class prepared and on time.",
      counts: { "1": 0, "2": 1, "3": 1, "4": 2, "5": 2 },
      average: 3.8333,
    },
  ],
  comments: ["Clear lessons and fair grading.", "More examples, please."],
};

const tooFew = {
  ...shown,
  responseCount: 3,
  insufficientResponses: true,
  questions: [],
  comments: [],
};

afterEach(async () => {
  cleanup();
  await session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(reply: NonNullable<Parameters<typeof renderFaculty>[1]>[string]) {
  return renderFaculty("/sections/section-1/evaluation-results", { [ROUTE]: reply });
}

describe("faculty EvaluationResultsPage (US-FORM-001)", () => {
  it("AC-FORM-001.5: shows totals per question and the comments, with no names", async () => {
    const view = open({ status: 200, body: shown });
    await screen.findByRole("heading", {
      level: 1,
      name: /Evaluation results · COMP 016 · BSCS 2-1/,
    });
    expect(screen.getByText("6 responses")).toBeInTheDocument();

    const question = screen
      .getByRole("heading", { name: /1\. Commitment/ })
      .closest("li") as HTMLElement;
    expect(within(question).getByText("3.83")).toBeInTheDocument();
    expect(within(question).getByText("5 Outstanding").nextElementSibling).toHaveTextContent("2");
    expect(within(question).getByText("2 Fair").nextElementSibling).toHaveTextContent("1");

    const comments = screen.getByRole("heading", { name: "Comments" }).closest("section")!;
    expect(
      within(comments)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Clear lessons and fair grading.", "More examples, please."]);
    expect(view.calls.filter((call) => call.route === ROUTE)).toHaveLength(1);
  });

  it("AC-FORM-001.8: says there are too few responses and shows no ratings or comments", async () => {
    open({ status: 200, body: tooFew });
    expect(await screen.findByText("Too few responses to show.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Totals per question" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Comments" })).not.toBeInTheDocument();
    expect(screen.queryByText(/average/)).not.toBeInTheDocument();
  });

  it("AC-FORM-001.5: shows a loading message while results load", async () => {
    open("pending");
    expect(await screen.findByText("Loading evaluation results…")).toBeInTheDocument();
  });

  it("AC-FORM-001.8: no responses yet still says too few responses to show", async () => {
    open({ status: 200, body: { ...tooFew, responseCount: 0 } });
    expect(await screen.findByText("Too few responses to show.")).toBeInTheDocument();
    expect(screen.getByText(/So far: 0 responses/)).toBeInTheDocument();
    expect(screen.queryByText(/average/)).not.toBeInTheDocument();
  });

  it("AC-FORM-001.5: shows an error with a Retry button that loads the results again", async () => {
    open([
      { status: 500, body: { code: "INTERNAL_ERROR", message: "Something went wrong." } },
      { status: 200, body: shown },
    ]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("6 responses")).toBeInTheDocument();
  });

  it("AC-FORM-001.5: a section that is not the caller's shows the not found page", async () => {
    open({ status: 404, body: { code: "RESOURCE_NOT_FOUND", message: "Section not found." } });
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
    expect(screen.queryByText(/Evaluation results/)).not.toBeInTheDocument();
  });

  it.each([
    ["results", shown],
    ["too few responses", tooFew],
  ])("has no axe violations with %s", async (_, body) => {
    const { container } = open({ status: 200, body });
    await screen.findByRole("heading", { level: 1, name: /COMP 016/ });
    expect((await screen.findAllByRole("heading", { level: 2 })).length).toBeGreaterThan(0);
    expect(
      (await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations,
    ).toEqual([]);
  });
});
