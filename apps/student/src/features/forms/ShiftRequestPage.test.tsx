import { mockApi } from "@cbpupsis/account/testing";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const LIST_ROUTE = "GET /student/shift-requests";
const FILE_ROUTE = "POST /student/shift-requests";
const PROGRAMS_ROUTE = "GET /student/shift-requests/programs";
const PROGRAMS = [
  {
    id: "60000000-0000-4000-8000-000000000002",
    code: "BSA",
    name: "Bachelor of Science in Accountancy",
    department: "Accountancy",
    college: "College of Accountancy and Finance",
  },
  {
    id: "60000000-0000-4000-8000-000000000003",
    code: "BSBA-MM",
    name: "Bachelor of Science in Business Administration major in Marketing Management",
    department: "Marketing Management",
    college: "College of Business Administration",
  },
];
const BSA_LABEL = "BSA: Bachelor of Science in Accountancy (College of Accountancy and Finance)";
const BSBA_LABEL =
  "BSBA-MM: Bachelor of Science in Business Administration major in Marketing Management " +
  "(College of Business Administration)";
const OPEN_ID = "50000000-0000-4000-8000-000000000001";

type Body = Record<string, unknown>;

/** One request as the API sends it (ShiftRequestRead, camelCase). */
function request(overrides: Body = {}): Body {
  return {
    id: OPEN_ID,
    requestId: OPEN_ID,
    studentId: me.id,
    studentNumber: "2021-00456-MN-0",
    studentName: "Juan Dela Cruz",
    currentProgramId: "60000000-0000-4000-8000-000000000001",
    currentProgramCode: "BSCS",
    currentProgramName: "Bachelor of Science in Computer Science",
    currentDepartment: "Computer Science",
    currentCollege: "CCIS",
    targetProgramId: "60000000-0000-4000-8000-000000000002",
    targetProgramCode: "BSA",
    targetProgramName: "Bachelor of Science in Accountancy",
    targetDepartment: "Accountancy",
    targetCollege: "CAF",
    reason: "I want to become a CPA.",
    state: "PENDING_RELEASE",
    remarks: null,
    rejectedStep: null,
    version: 1,
    createdAt: "2026-12-01T02:00:00Z",
    updatedAt: "2026-12-01T02:00:00Z",
    ...overrides,
  };
}

function conflict(code: string, details: Body): { status: number; body: Body } {
  return {
    status: 409,
    body: {
      status: 409,
      message: "Conflict",
      detail: "API wording",
      request_id: "r-1",
      code,
      details,
    },
  };
}

function openPage(routes: Parameters<typeof mockApi>[0] = {}) {
  signInDirectly();
  const api = mockApi({
    [ME_ROUTE]: { status: 200, body: me },
    [LIST_ROUTE]: { status: 200, body: [] },
    [PROGRAMS_ROUTE]: { status: 200, body: PROGRAMS },
    ...routes,
  });
  renderApp("/forms/shift");
  return { api, user: userEvent.setup() };
}

const form = () => screen.findByRole("form", { name: "Request a shift" });

const PROGRAM_LABEL = "Target program (required)";

async function choose(
  shiftForm: HTMLElement,
  user: ReturnType<typeof userEvent.setup>,
  label: string,
) {
  const select = within(shiftForm).getByLabelText(PROGRAM_LABEL);
  await waitFor(() => expect(select).toBeEnabled());
  await user.selectOptions(select, within(select).getByRole("option", { name: label }));
}

async function fill(
  user: ReturnType<typeof userEvent.setup>,
  label = BSA_LABEL,
  reason = "I want to become a CPA.",
) {
  const shiftForm = await form();
  await choose(shiftForm, user, label);
  await user.type(within(shiftForm).getByLabelText("Why do you want to shift? (required)"), reason);
  await user.click(within(shiftForm).getByRole("button", { name: "Send shift request" }));
  return shiftForm;
}

afterEach(() => {
  session.signOut();
  vi.unstubAllGlobals();
});

describe("ShiftRequestPage form (US-FORM-004)", () => {
  it("lists the programs the student may shift to, with each college", async () => {
    openPage();
    const shiftForm = await form();
    const select = within(shiftForm).getByLabelText(PROGRAM_LABEL);
    expect(await within(select).findByRole("option", { name: BSA_LABEL })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: BSBA_LABEL })).toBeInTheDocument();
    expect(
      within(shiftForm).getByLabelText("Why do you want to shift? (required)"),
    ).toBeInTheDocument();
  });

  it("AC-FORM-004.1: files the request and confirms it with its state", async () => {
    const { api, user } = openPage({
      [LIST_ROUTE]: [
        { status: 200, body: [] },
        { status: 200, body: [request()] },
      ],
      [FILE_ROUTE]: { status: 201, body: request() },
    });
    await fill(user);
    expect(
      await screen.findByText(/Shift request sent\. State: Pending release\./),
    ).toBeInTheDocument();
    const [call] = api.called(FILE_ROUTE);
    expect(call!.body).toEqual({ targetProgramCode: "BSA", reason: "I want to become a CPA." });
    // The list reloads and shows the new request with its state in text.
    const list = screen.getByRole("region", { name: "My shift requests" });
    expect(await within(list).findByText("BSCS to BSA")).toBeInTheDocument();
    expect(within(list).getByText("Pending release")).toBeInTheDocument();
  });

  it("asks for both fields and sends nothing when they are empty", async () => {
    const { api, user } = openPage();
    const shiftForm = await form();
    await user.click(within(shiftForm).getByRole("button", { name: "Send shift request" }));
    expect(
      await within(shiftForm).findByText("Choose the program you want to shift to."),
    ).toBeInTheDocument();
    expect(within(shiftForm).getByText("Give a reason for your shift.")).toBeInTheDocument();
    expect(api.called(FILE_ROUTE)).toHaveLength(0);
  });

  it("AC-FORM-004.2: 409 SHIFT_HOLD_OPEN lists the open holds", async () => {
    const { user } = openPage({
      [FILE_ROUTE]: conflict("SHIFT_HOLD_OPEN", {
        holds: [
          {
            type: "FINANCIAL",
            office: "Cashier",
            description: "Unpaid tuition",
            amountOutstanding: "1500.00",
            currency: "PHP",
          },
          { type: "ACADEMIC", office: "Registrar", description: "Missing grade", currency: "PHP" },
        ],
      }),
    });
    const shiftForm = await fill(user);
    const alert = await within(shiftForm).findByRole("alert");
    expect(alert).toHaveTextContent("Resolve your open holds before you request a shift:");
    expect(alert).toHaveTextContent("Cashier: Unpaid tuition (PHP 1,500.00 outstanding)");
    expect(alert).toHaveTextContent("Registrar: Missing grade");
  });

  it("AC-FORM-004.2: 409 SHIFT_REQUEST_ALREADY_OPEN links to the open request", async () => {
    const { user } = openPage({
      [LIST_ROUTE]: { status: 200, body: [request({ state: "PENDING_ACCEPTANCE" })] },
      [FILE_ROUTE]: conflict("SHIFT_REQUEST_ALREADY_OPEN", {
        requestId: OPEN_ID,
        state: "PENDING_ACCEPTANCE",
      }),
    });
    const shiftForm = await fill(user, BSBA_LABEL);
    const alert = await within(shiftForm).findByRole("alert");
    expect(alert).toHaveTextContent("You already have an open shift request.");
    const link = within(alert).getByRole("link", { name: "View your open request" });
    expect(link).toHaveAttribute("href", `#shift-request-${OPEN_ID}`);
    expect(document.getElementById(`shift-request-${OPEN_ID}`)).toHaveTextContent(
      "Pending acceptance",
    );
  });

  it("404 RESOURCE_NOT_FOUND says the program is no longer open", async () => {
    const { user } = openPage({
      [FILE_ROUTE]: {
        status: 404,
        body: { status: 404, message: "Not found", detail: "Missing", code: "RESOURCE_NOT_FOUND" },
      },
    });
    const shiftForm = await fill(user);
    expect(await within(shiftForm).findByRole("alert")).toHaveTextContent(
      "That program is no longer open for shifting.",
    );
  });

  it("says so when no program is open, and keeps the select disabled", async () => {
    openPage({ [PROGRAMS_ROUTE]: { status: 200, body: [] } });
    const shiftForm = await form();
    expect(
      await within(shiftForm).findByText(
        "No other programs are open for shifting right now. Ask the Registrar.",
      ),
    ).toBeInTheDocument();
    expect(within(shiftForm).getByLabelText(PROGRAM_LABEL)).toBeDisabled();
  });

  it("offers a retry when the programs fail to load", async () => {
    const { user } = openPage({
      [PROGRAMS_ROUTE]: [
        { status: 500, body: { status: 500, message: "Error", detail: "Boom" } },
        { status: 200, body: PROGRAMS },
      ],
    });
    const shiftForm = await form();
    await user.click(
      await within(shiftForm).findByRole("button", { name: "Retry loading programs" }),
    );
    expect(
      await within(within(shiftForm).getByLabelText(PROGRAM_LABEL)).findByRole("option", {
        name: BSA_LABEL,
      }),
    ).toBeInTheDocument();
  });
});

describe("ShiftRequestPage list (US-FORM-004)", () => {
  it("shows each request's state as an icon and text, with rejection remarks", async () => {
    openPage({
      [LIST_ROUTE]: {
        status: 200,
        body: [
          request({
            state: "REJECTED",
            rejectedStep: "PENDING_RELEASE",
            remarks: "Finish the current year first.",
          }),
        ],
      },
    });
    const list = await screen.findByRole("region", { name: "My shift requests" });
    const state = await within(list).findByText("Rejected at release");
    expect(state.parentElement!.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(within(list).getByText("Finish the current year first.")).toBeInTheDocument();
  });

  it("shows a loading message", async () => {
    openPage({ [LIST_ROUTE]: "pending" });
    expect(await screen.findByText("Loading your shift requests")).toBeInTheDocument();
  });

  it("says when there are no requests", async () => {
    openPage();
    expect(await screen.findByText("You have not filed a shift request.")).toBeInTheDocument();
  });

  it("offers Retry on an error, and recovers", async () => {
    const { user } = openPage({
      [LIST_ROUTE]: [
        { status: 500, body: { status: 500, message: "Error", detail: "Boom" } },
        { status: 200, body: [request()] },
      ],
    });
    expect(await screen.findByText("We couldn't load your shift requests.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("BSCS to BSA")).toBeInTheDocument();
  });
});

describe("ShiftRequestPage accessibility", () => {
  it("can be filed with the keyboard alone", async () => {
    const { api, user } = openPage({ [FILE_ROUTE]: { status: 201, body: request() } });
    const shiftForm = await form();
    const select = within(shiftForm).getByLabelText(PROGRAM_LABEL);
    await waitFor(() => expect(select).toBeEnabled());
    select.focus();
    await user.selectOptions(select, "BSA");
    expect(select).toHaveFocus();
    await user.tab();
    await user.keyboard("Career change.");
    await user.tab();
    expect(within(shiftForm).getByRole("button", { name: "Send shift request" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.called(FILE_ROUTE)).toHaveLength(1));
  });

  it("works at 320px and has no axe violations, with a refusal showing", async () => {
    vi.stubGlobal("innerWidth", 320);
    window.dispatchEvent(new Event("resize"));
    const { user } = openPage({
      [LIST_ROUTE]: { status: 200, body: [request()] },
      [FILE_ROUTE]: conflict("SHIFT_REQUEST_ALREADY_OPEN", { requestId: OPEN_ID }),
    });
    await screen.findByText("BSCS to BSA");
    const shiftForm = await fill(user);
    await within(shiftForm).findByRole("alert");
    await expectNoA11yViolations(document.body);
  });
});
