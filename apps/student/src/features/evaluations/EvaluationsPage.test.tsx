import { mockApi } from "@cbpupsis/account/testing";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const LIST_ROUTE = "GET /student/evaluations";
const SUBMIT_ROUTE = "POST /student/evaluations";
const NOTICE = "Your name is not stored with your answers.";

const WEB = "22222222-2222-2222-2222-222222222222";
const DATA = "33333333-3333-3333-3333-333333333333";

function listBody(overrides: Record<string, unknown> = {}) {
  return {
    period: {
      id: "44444444-4444-4444-4444-444444444444",
      academicTermId: "00000000-0000-0000-0000-000000000001",
      opensAt: "2026-11-01T00:00:00Z",
      closesAt: "2026-12-15T15:59:00Z",
      isOpen: true,
    },
    questions: [
      { id: "commitment", text: "Commitment: comes to class prepared and on time." },
      { id: "knowledge_of_subject", text: "Knowledge of subject: explains the lessons clearly." },
    ],
    scale: { min: 1, max: 5 },
    sections: [
      {
        sectionId: WEB,
        sectionName: "BSCS 3-1",
        courseCode: "COMP 016",
        courseTitle: "Web Development",
        instructorName: "AJ San Luis",
        evaluated: false,
      },
      {
        sectionId: DATA,
        sectionName: "BSCS 3-1",
        courseCode: "COMP 018",
        courseTitle: "Database Administration",
        instructorName: "Maria Santos",
        evaluated: true,
      },
    ],
    ...overrides,
  };
}

function openPage(routes: Parameters<typeof mockApi>[0] = {}) {
  signInDirectly();
  const api = mockApi({
    [ME_ROUTE]: { status: 200, body: me },
    [LIST_ROUTE]: { status: 200, body: listBody() },
    ...routes,
  });
  renderApp("/evaluations");
  return { api, user: userEvent.setup() };
}

/** The card of one class, found by its course heading. */
async function classCard(name: string) {
  const heading = await screen.findByRole("heading", { name, level: 3 });
  return heading.closest("li") as HTMLElement;
}

/** Opens the form for Web Development and rates every question. */
async function fillForm(user: ReturnType<typeof userEvent.setup>, comment = "") {
  await user.click(await screen.findByRole("button", { name: "Evaluate COMP 016, BSCS 3-1" }));
  const first = screen.getByRole("group", { name: /1\. Commitment/ });
  await user.click(within(first).getByRole("radio", { name: "5 Outstanding" }));
  const second = screen.getByRole("group", { name: /2\. Knowledge of subject/ });
  await user.click(within(second).getByRole("radio", { name: "4 Very satisfactory" }));
  if (comment) {
    await user.type(screen.getByLabelText("Comment for your instructor (optional)"), comment);
  }
}

afterEach(() => {
  session.signOut();
  vi.unstubAllGlobals();
});

describe("EvaluationsPage (US-FORM-001)", () => {
  it("AC-FORM-001.1: lists each enrolled section with its instructor, and Done or To do", async () => {
    openPage();

    const web = await classCard("COMP 016 Web Development");
    expect(within(web).getByText("AJ San Luis")).toBeInTheDocument();
    expect(within(web).getByText("BSCS 3-1")).toBeInTheDocument();
    expect(within(web).getByText("To do")).toBeInTheDocument();

    const data = await classCard("COMP 018 Database Administration");
    expect(within(data).getByText("Maria Santos")).toBeInTheDocument();
    expect(within(data).getByText("Done")).toBeInTheDocument();
    // A class already evaluated cannot be opened again.
    expect(within(data).queryByRole("button", { name: /Evaluate/ })).not.toBeInTheDocument();
  });

  it("AC-FORM-001.1: is reached from Evaluations under Forms & Requests in the sidebar", async () => {
    localStorage.setItem("student-sidebar-expanded", "true");
    const { user } = openPage();
    await screen.findByRole("heading", { name: "Faculty Evaluation", level: 1 });
    const nav = screen.getByRole("navigation", { name: "Student modules" });
    const forms = within(nav).getByRole("button", { name: "Forms & Requests" });
    if (forms.getAttribute("aria-expanded") !== "true") await user.click(forms);
    expect(within(nav).getByRole("link", { name: "Evaluations" })).toHaveAttribute(
      "href",
      "/evaluations",
    );
    localStorage.removeItem("student-sidebar-expanded");
  });

  it("AC-FORM-001.2: says the name is not stored before the first question", async () => {
    const { user } = openPage();
    await user.click(await screen.findByRole("button", { name: "Evaluate COMP 016, BSCS 3-1" }));

    const notice = screen.getByText(NOTICE);
    const firstQuestion = screen.getByRole("group", { name: /1\. Commitment/ });
    expect(
      notice.compareDocumentPosition(firstQuestion) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("AC-FORM-001.2: sends the ratings and comment, then the section shows as Done", async () => {
    const { api, user } = openPage({
      [SUBMIT_ROUTE]: { status: 201, body: { sectionId: WEB, evaluated: true } },
    });
    await fillForm(user, "  Clear and fair.  ");
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));

    expect(await screen.findByText("Evaluation sent")).toBeInTheDocument();
    expect(api.called(SUBMIT_ROUTE)[0]?.body).toEqual({
      sectionId: WEB,
      ratings: { commitment: 5, knowledge_of_subject: 4 },
      comment: "Clear and fair.",
    });
    const web = await classCard("COMP 016 Web Development");
    expect(within(web).getByText("Done")).toBeInTheDocument();
    expect(within(web).queryByRole("button", { name: /Evaluate/ })).not.toBeInTheDocument();
    // Nothing that names the student is sent with the answers.
    expect(JSON.stringify(api.called(SUBMIT_ROUTE)[0]?.body)).not.toContain(me.id);
  });

  it("AC-FORM-001.2: sends a blank comment as null", async () => {
    const { api, user } = openPage({
      [SUBMIT_ROUTE]: { status: 201, body: { sectionId: WEB, evaluated: true } },
    });
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));
    await screen.findByText("Evaluation sent");
    expect(api.called(SUBMIT_ROUTE)[0]?.body).toMatchObject({ comment: null });
  });

  it("AC-FORM-001.2: does not send until every question is rated", async () => {
    const { api, user } = openPage();
    await user.click(await screen.findByRole("button", { name: "Evaluate COMP 016, BSCS 3-1" }));
    const first = screen.getByRole("group", { name: /1\. Commitment/ });
    await user.click(within(first).getByRole("radio", { name: "3 Satisfactory" }));
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Rate every question before you send. 1 question is not rated yet.",
    );
    expect(screen.getByText("Choose a rating for this question.")).toBeInTheDocument();
    expect(api.called(SUBMIT_ROUTE)).toHaveLength(0);
  });

  it("AC-FORM-001.4: a second submission says the class is already evaluated", async () => {
    const { user } = openPage({
      [SUBMIT_ROUTE]: {
        status: 409,
        body: {
          code: "EVALUATION_ALREADY_SUBMITTED",
          message: "You already evaluated this section.",
        },
      },
    });
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You already evaluated this class.",
    );
    const web = await classCard("COMP 016 Web Development");
    expect(within(web).getByText("Done")).toBeInTheDocument();
  });

  it("AC-FORM-001.6: a closed period shows the evaluation period dates", async () => {
    const { user } = openPage({
      [SUBMIT_ROUTE]: {
        status: 403,
        body: {
          code: "EVALUATION_PERIOD_CLOSED",
          message: "The faculty evaluation period is closed.",
          opensAt: "2026-11-01T00:00:00Z",
          closesAt: "2026-12-15T15:59:00Z",
        },
      },
    });
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The evaluation period is closed.");
    expect(alert).toHaveTextContent("November 1, 2026");
    expect(alert).toHaveTextContent("December 15, 2026");
  });

  it("AC-FORM-001.6: a closed period with no dates set says so", async () => {
    const { user } = openPage({
      [SUBMIT_ROUTE]: {
        status: 403,
        body: { code: "EVALUATION_PERIOD_CLOSED", opensAt: null, closesAt: null },
      },
    });
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No evaluation period is set for this term.",
    );
  });

  it("AC-FORM-001.6: a period that is not open shows its dates and no Evaluate button", async () => {
    openPage({
      [LIST_ROUTE]: {
        status: 200,
        body: listBody({
          period: { ...listBody().period, isOpen: false },
        }),
      },
    });
    expect(await screen.findByText(/Evaluations are not open now/)).toHaveTextContent(
      /November 1, 2026.*December 15, 2026/,
    );
    expect(screen.queryByRole("button", { name: /Evaluate/ })).not.toBeInTheDocument();
  });

  it("AC-FORM-001.7: a class the student is not enrolled in is refused in words", async () => {
    const { user } = openPage({
      [SUBMIT_ROUTE]: {
        status: 404,
        body: { code: "RESOURCE_NOT_FOUND", message: "Section not found." },
      },
    });
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Send evaluation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This class is not in your enrollment.",
    );
  });

  it("AC-FORM-001.1: shows a loading message while the list loads", async () => {
    openPage({ [LIST_ROUTE]: "pending" });
    expect(await screen.findByText("Loading your evaluations")).toBeInTheDocument();
  });

  it("AC-FORM-001.1: says so when no evaluation period is set up", async () => {
    openPage({
      [LIST_ROUTE]: { status: 200, body: listBody({ period: null, sections: [] }) },
    });
    expect(await screen.findByText(/No evaluation period is set up yet/)).toBeInTheDocument();
  });

  it("AC-FORM-001.1: says so when there are no enrolled classes to evaluate", async () => {
    openPage({ [LIST_ROUTE]: { status: 200, body: listBody({ sections: [] }) } });
    expect(
      await screen.findByText("You have no enrolled classes to evaluate this term."),
    ).toBeInTheDocument();
  });

  it("AC-FORM-001.1: shows an error with a Retry button that loads the list again", async () => {
    const { user } = openPage({
      [LIST_ROUTE]: [
        { status: 500, body: { code: "INTERNAL_ERROR", message: "Something broke." } },
        { status: 200, body: listBody() },
      ],
    });
    expect(
      await screen.findByRole("heading", { name: "We could not load your evaluations" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await classCard("COMP 016 Web Development")).toBeInTheDocument();
  });

  it("AC-FORM-001.2: works with the keyboard alone", async () => {
    const { api, user } = openPage({
      [SUBMIT_ROUTE]: { status: 201, body: { sectionId: WEB, evaluated: true } },
    });
    const evaluate = await screen.findByRole("button", { name: "Evaluate COMP 016, BSCS 3-1" });
    evaluate.focus();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Evaluate COMP 016, BSCS 3-1" })).toHaveFocus(),
    );

    for (const [group, rating] of [
      [/1\. Commitment/, "5 Outstanding"],
      [/2\. Knowledge of subject/, "4 Very satisfactory"],
    ] as const) {
      within(screen.getByRole("group", { name: group }))
        .getByRole("radio", { name: rating })
        .focus();
      await user.keyboard(" ");
    }
    screen.getByRole("button", { name: "Send evaluation" }).focus();
    await user.keyboard("{Enter}");

    expect(await screen.findByText("Evaluation sent")).toBeInTheDocument();
    expect(api.called(SUBMIT_ROUTE)[0]?.body).toMatchObject({
      ratings: { commitment: 5, knowledge_of_subject: 4 },
    });
  });

  it("has no axe violations on the list or the open form", async () => {
    const { user } = openPage();
    await classCard("COMP 016 Web Development");
    await expectNoA11yViolations(document.body);

    await user.click(screen.getByRole("button", { name: "Evaluate COMP 016, BSCS 3-1" }));
    await screen.findByText(NOTICE);
    await expectNoA11yViolations(document.body);
  });
});
