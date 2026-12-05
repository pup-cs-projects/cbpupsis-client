import { mockApi } from "@cbpupsis/account/testing";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const STANDING_ROUTE = "GET /student/standing";
const APPEALS_ROUTE = "GET /student/standing-appeals";
const FILE_ROUTE = "POST /student/standing-appeals";
const TERM_ID = "30000000-0000-4000-8000-000000000001";

type Body = Record<string, unknown>;

/** A stored standing as the API sends it (StandingRead, camelCase). */
function standing(overrides: Body = {}): Body {
  return {
    standing: "Good Standing",
    unitReduction: 0,
    deficiencyPercentage: "0.00",
    computedAt: "2026-06-30T02:00:00Z",
    consequence: "No academic restrictions or unit reduction.",
    academicTermId: TERM_ID,
    term: "2025-2026 Second Semester",
    ...overrides,
  };
}

/** One appeal as the API sends it (StandingAppealRead). */
function appeal(overrides: Body = {}): Body {
  return {
    appealId: "40000000-0000-4000-8000-000000000001",
    studentId: me.id,
    academicTermId: TERM_ID,
    term: "2025-2026 Second Semester",
    currentStanding: "Probation",
    reason: "Medical absence during finals week.",
    state: "PENDING_REVIEW",
    remarks: null,
    reviewedBy: null,
    resolvedAt: null,
    createdAt: "2026-07-01T02:00:00Z",
    ...overrides,
  };
}

function conflict(code: string): { status: number; body: Body } {
  return {
    status: 409,
    body: { status: 409, message: "Conflict", detail: "API wording", request_id: "r-1", code },
  };
}

function openPage(routes: Parameters<typeof mockApi>[0] = {}) {
  signInDirectly();
  const api = mockApi({
    [ME_ROUTE]: { status: 200, body: me },
    [STANDING_ROUTE]: { status: 200, body: standing() },
    [APPEALS_ROUTE]: { status: 200, body: [] },
    ...routes,
  });
  renderApp("/standing");
  return api;
}

const card = () => screen.getByRole("region", { name: "Current standing" });

async function loaded() {
  return screen.findByRole("region", { name: "Current standing" });
}

/** The tier text sits beside an icon: the meaning never rests on color alone. */
function expectIconAndText(tier: string) {
  const line = within(card()).getByText(tier, { selector: "span" }).parentElement!;
  expect(line.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  expect(line).toHaveTextContent(tier);
}

afterEach(() => {
  session.signOut();
  vi.unstubAllGlobals();
});

describe("StandingPage tiers (US-ACAD-001)", () => {
  it("AC-ACAD-001.11: Good Standing at 0 percent shows no reduction and no appeal button", async () => {
    openPage();
    await loaded();
    expectIconAndText("Good Standing");
    expect(card()).toHaveTextContent("Good Standing: your load next term is not reduced.");
    expect(card()).toHaveTextContent("0.00%");
    expect(card()).toHaveTextContent("None");
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
  });

  it("AC-ACAD-001.2: Warning Level 1 at 15.00 percent has no unit reduction", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "Warning Level 1", deficiencyPercentage: "15.00" }),
      },
    });
    await loaded();
    expectIconAndText("Warning Level 1");
    expect(card()).toHaveTextContent(
      "Warning Level 1: your load next term is not reduced. It lifts when you pass every unit in a term.",
    );
    expect(card()).toHaveTextContent("15.00%");
    // Warning Level 1 restricts nothing, so it cannot be appealed (409 ACAD_APPEAL_NOT_ALLOWED).
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
  });

  it("AC-ACAD-001.3: Warning Level 2 lowers next term's ceiling by 3 units", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({
          standing: "Warning Level 2",
          unitReduction: 3,
          deficiencyPercentage: "30.00",
        }),
      },
    });
    await loaded();
    expectIconAndText("Warning Level 2");
    expect(card()).toHaveTextContent(
      "Warning Level 2: your limit next term is 3 units lower. It lifts when you pass every unit in a term.",
    );
    expect(card()).toHaveTextContent("Reduced by 3 units");
    expect(screen.getByRole("button", { name: "Appeal this standing" })).toBeInTheDocument();
  });

  it("AC-ACAD-001.4: Probation lowers next term's ceiling by 6 units", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "Probation", unitReduction: 6, deficiencyPercentage: "50.00" }),
      },
    });
    await loaded();
    expectIconAndText("Probation");
    expect(card()).toHaveTextContent(
      "Probation: your limit next term is 6 units lower. It lifts when you pass every unit in a term.",
    );
    expect(card()).toHaveTextContent("Reduced by 6 units");
    expect(screen.getByRole("button", { name: "Appeal this standing" })).toBeInTheDocument();
  });

  it("AC-ACAD-001.5: College Dropping blocks enrollment and keeps shifting open", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "College Dropping", deficiencyPercentage: "75.00" }),
      },
    });
    await loaded();
    expectIconAndText("College Dropping");
    expect(card()).toHaveTextContent(
      "College Dropping: you cannot enroll in your college next term, but you may still shift to another college. It lifts only if the Dean grants your appeal.",
    );
    expect(card()).toHaveTextContent("Enrollment blocked");
    expect(screen.getByRole("button", { name: "Appeal this standing" })).toBeInTheDocument();
  });

  it("AC-ACAD-001.6: University Dismissal blocks enrollment", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "University Dismissal", deficiencyPercentage: "75.01" }),
      },
    });
    await loaded();
    expectIconAndText("University Dismissal");
    expect(card()).toHaveTextContent(
      "University Dismissal: you cannot enroll next term. It lifts only if the Dean grants your appeal.",
    );
    expect(card()).toHaveTextContent("Enrollment blocked");
  });

  it("AC-ACAD-001.7: a student back from Probation reads Good Standing with no reduction", async () => {
    openPage({
      [STANDING_ROUTE]: { status: 200, body: standing({ term: "2026-2027 First Semester" }) },
      [APPEALS_ROUTE]: {
        status: 200,
        body: [appeal({ state: "DENIED", remarks: "Records do not support the claim." })],
      },
    });
    await loaded();
    expectIconAndText("Good Standing");
    expect(card()).toHaveTextContent("2026-2027 First Semester");
    expect(card()).toHaveTextContent("None");
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
  });

  it("AC-ACAD-001.7: once the Dean grants an appeal, the API's Good Standing shows with no button", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ deficiencyPercentage: "40.00", appealAvailable: false }),
      },
      [APPEALS_ROUTE]: {
        status: 200,
        body: [appeal({ state: "GRANTED", remarks: "Medical records verified." })],
      },
    });
    await loaded();
    expectIconAndText("Good Standing");
    expect(card()).toHaveTextContent("None");
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
    expect(await screen.findByText("Granted")).toBeInTheDocument();
  });

  it("AC-ACAD-001.8: with no completed term, shows Good Standing and Not evaluated yet, never 0", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({
          deficiencyPercentage: null,
          academicTermId: null,
          term: null,
          computedAt: null,
        }),
      },
    });
    await loaded();
    expectIconAndText("Good Standing");
    expect(card()).toHaveTextContent("Not evaluated yet");
    expect(card()).toHaveTextContent("No completed term yet");
    expect(card().textContent).not.toMatch(/\b0(\.00)?%/);
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
  });

  it.each([
    "Good Standing",
    "Warning Level 1",
    "Warning Level 2",
    "Probation",
    "College Dropping",
    "University Dismissal",
  ])("AC-ACAD-001.1: %s shows an icon and its name in text", async (tier) => {
    openPage({ [STANDING_ROUTE]: { status: 200, body: standing({ standing: tier }) } });
    await loaded();
    expectIconAndText(tier);
    expect(document.body).not.toHaveTextContent("Suspension");
  });
});

describe("StandingPage appeal availability (US-ACAD-001)", () => {
  it("AC-ACAD-001.10: Warning Level 1 shows no appeal button", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "Warning Level 1", deficiencyPercentage: "10.00" }),
      },
    });
    await loaded();
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
  });

  it.each(["Warning Level 2", "Probation", "College Dropping", "University Dismissal"])(
    "AC-ACAD-001.10: %s shows the appeal button",
    async (tier) => {
      openPage({ [STANDING_ROUTE]: { status: 200, body: standing({ standing: tier }) } });
      await loaded();
      expect(screen.getByRole("button", { name: "Appeal this standing" })).toBeEnabled();
    },
  );

  it("AC-ACAD-001.10: follows the API's appealAvailable flag when it sends one", async () => {
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "Probation", unitReduction: 6, appealAvailable: false }),
      },
    });
    await loaded();
    expect(screen.queryByRole("button", { name: "Appeal this standing" })).toBeNull();
  });
});

describe("StandingPage appeals (US-ACAD-001)", () => {
  const probation = {
    [STANDING_ROUTE]: {
      status: 200,
      body: standing({ standing: "Probation", unitReduction: 6, deficiencyPercentage: "40.00" }),
    },
  };

  it("AC-ACAD-001.10: files an appeal with the term and reason, then shows it pending review", async () => {
    const user = userEvent.setup();
    const api = openPage({
      ...probation,
      [APPEALS_ROUTE]: [
        { status: 200, body: [] },
        { status: 200, body: [appeal()] },
      ],
      [FILE_ROUTE]: { status: 201, body: appeal() },
    });
    await loaded();
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await user.type(
      screen.getByLabelText("Why are you appealing? (required)"),
      "  Medical absence during finals week.  ",
    );
    await user.click(screen.getByRole("button", { name: "Send appeal" }));

    expect(await screen.findByText(/Appeal sent\./)).toBeInTheDocument();
    expect(api.called(FILE_ROUTE)).toEqual([
      expect.objectContaining({
        body: { term: TERM_ID, reason: "Medical absence during finals week." },
        authorization: "Bearer access-1",
      }),
    ]);
    const list = screen.getByRole("region", { name: "My appeals" });
    expect(await within(list).findByText("Pending review")).toBeInTheDocument();
    expect(within(list).queryByText("Dean's remarks")).toBeNull();
  });

  it("AC-ACAD-001.10: sends an optional supporting document link with the appeal", async () => {
    const user = userEvent.setup();
    const api = openPage({ ...probation, [FILE_ROUTE]: { status: 201, body: appeal() } });
    await loaded();
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await user.type(screen.getByLabelText("Why are you appealing? (required)"), "Medical absence.");
    await user.type(
      screen.getByLabelText("Link to a supporting document (optional)"),
      "https://drive.google.com/file/d/abc/view",
    );
    await user.click(screen.getByRole("button", { name: "Send appeal" }));

    expect(await screen.findByText(/Appeal sent\./)).toBeInTheDocument();
    expect(api.called(FILE_ROUTE)).toEqual([
      expect.objectContaining({
        body: {
          term: TERM_ID,
          reason: "Medical absence.",
          supportingDocUrl: "https://drive.google.com/file/d/abc/view",
        },
      }),
    ]);
  });

  it("refuses a supporting document link that is not https, without calling the API", async () => {
    const user = userEvent.setup();
    const api = openPage(probation);
    await loaded();
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await user.type(screen.getByLabelText("Why are you appealing? (required)"), "Reason");
    await user.type(
      screen.getByLabelText("Link to a supporting document (optional)"),
      "http://example.com/doc",
    );
    await user.click(screen.getByRole("button", { name: "Send appeal" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a link that starts with https://.",
    );
    expect(api.called(FILE_ROUTE)).toHaveLength(0);
  });

  it("asks for a reason before sending, without calling the API", async () => {
    const user = userEvent.setup();
    const api = openPage(probation);
    await loaded();
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await user.click(screen.getByRole("button", { name: "Send appeal" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Give a reason for your appeal.");
    expect(api.called(FILE_ROUTE)).toHaveLength(0);
  });

  it("AC-ACAD-001.10: 409 ACAD_APPEAL_NOT_ALLOWED shows its own message", async () => {
    const user = userEvent.setup();
    openPage({ ...probation, [FILE_ROUTE]: conflict("ACAD_APPEAL_NOT_ALLOWED") });
    await loaded();
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await user.type(screen.getByLabelText("Why are you appealing? (required)"), "Reason");
    await user.click(screen.getByRole("button", { name: "Send appeal" }));
    expect(
      await screen.findByText(
        "Only Warning Level 2, Probation, College Dropping, or University Dismissal can be appealed, so this standing cannot be.",
      ),
    ).toBeInTheDocument();
  });

  it("AC-ACAD-001.10: 409 ACAD_APPEAL_ALREADY_OPEN shows its own message", async () => {
    const user = userEvent.setup();
    openPage({ ...probation, [FILE_ROUTE]: conflict("ACAD_APPEAL_ALREADY_OPEN") });
    await loaded();
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await user.type(screen.getByLabelText("Why are you appealing? (required)"), "Reason");
    await user.click(screen.getByRole("button", { name: "Send appeal" }));
    expect(
      await screen.findByText(
        "You already have an appeal under review for this term. Wait for the Dean's decision before filing another.",
      ),
    ).toBeInTheDocument();
  });

  it("AC-ACAD-001.10: lists each appeal's state, with the Dean's remarks once decided", async () => {
    openPage({
      ...probation,
      [APPEALS_ROUTE]: {
        status: 200,
        body: [
          appeal(),
          appeal({
            appealId: "40000000-0000-4000-8000-000000000002",
            term: "2024-2025 Second Semester",
            currentStanding: "Warning Level 2",
            state: "GRANTED",
            remarks: "Medical records verified.",
            resolvedAt: "2025-07-10T02:00:00Z",
          }),
        ],
      },
    });
    const pending = await screen.findByRole("article", {
      name: "Appeal for 2025-2026 Second Semester",
    });
    expect(pending).toHaveTextContent("Pending review");
    expect(pending.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(pending).not.toHaveTextContent("Dean's remarks");
    const granted = screen.getByRole("article", { name: "Appeal for 2024-2025 Second Semester" });
    expect(granted).toHaveTextContent("Granted");
    expect(granted).toHaveTextContent("Dean's remarksMedical records verified.");
    expect(granted).toHaveTextContent("Warning Level 2");
  });
});

describe("StandingPage loading, empty, and error", () => {
  it("shows loading messages while the reads are in flight", async () => {
    openPage({ [STANDING_ROUTE]: "pending", [APPEALS_ROUTE]: "pending" });
    expect(await screen.findByText("Loading your standing")).toBeInTheDocument();
    expect(screen.getByText("Loading your appeals")).toBeInTheDocument();
  });

  it("says when there are no appeals", async () => {
    openPage();
    expect(await screen.findByText("You have not filed a standing appeal.")).toBeInTheDocument();
  });

  it("offers Retry when the standing fails to load, and recovers", async () => {
    const user = userEvent.setup();
    openPage({
      [STANDING_ROUTE]: [
        { status: 500, body: { status: 500, message: "Error", detail: "Server error" } },
        { status: 200, body: standing() },
      ],
    });
    expect(await screen.findByText("We couldn't load your standing.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await loaded();
  });

  it("offers Retry when the appeals fail to load", async () => {
    const user = userEvent.setup();
    const api = openPage({ [APPEALS_ROUTE]: ["offline", { status: 200, body: [] }] });
    expect(await screen.findByText("We couldn't load your appeals.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry appeals" }));
    expect(await screen.findByText("You have not filed a standing appeal.")).toBeInTheDocument();
    expect(api.called(APPEALS_ROUTE)).toHaveLength(2);
  });
});

describe("StandingPage access", () => {
  it("is listed under Academics in the sidebar", async () => {
    const user = userEvent.setup();
    openPage();
    await loaded();
    await user.click(screen.getAllByRole("button", { name: "Academics" })[0]!);
    const links = await screen.findAllByRole("link", { name: "Standing" });
    expect(links[0]).toHaveAttribute("href", "/standing");
  });

  it("files an appeal with the keyboard alone", async () => {
    const user = userEvent.setup();
    const api = openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "Warning Level 2", unitReduction: 3 }),
      },
      [FILE_ROUTE]: { status: 201, body: appeal({ currentStanding: "Warning Level 2" }) },
    });
    await loaded();
    const open = screen.getByRole("button", { name: "Appeal this standing" });
    open.focus();
    await user.keyboard("{Enter}");
    const reason = screen.getByLabelText("Why are you appealing? (required)");
    expect(reason).toHaveFocus();
    await user.keyboard("Family emergency");
    await user.tab();
    expect(screen.getByLabelText("Link to a supporting document (optional)")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Send appeal" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.called(FILE_ROUTE)).toHaveLength(1));
  });

  it("works at 320px wide and passes the axe check", async () => {
    vi.stubGlobal("innerWidth", 320);
    window.dispatchEvent(new Event("resize"));
    const user = userEvent.setup();
    openPage({
      [STANDING_ROUTE]: {
        status: 200,
        body: standing({ standing: "Probation", unitReduction: 6, deficiencyPercentage: "40.00" }),
      },
      [APPEALS_ROUTE]: {
        status: 200,
        body: [appeal({ state: "DENIED", remarks: "Not supported." })],
      },
    });
    await loaded();
    await screen.findByText("Denied");
    // One column until lg; nothing fixed wider than the phone's content area.
    const grid = card().parentElement!.parentElement!;
    expect(grid).toHaveClass("grid-cols-1");
    for (const element of [grid, ...Array.from(grid.querySelectorAll("*"))]) {
      const classes = Array.from(element.classList);
      expect(classes.filter((name) => /^(w|min-w)-\[\d+px\]$/.test(name))).toEqual([]);
    }
    await expectNoA11yViolations(document.body);
    await user.click(screen.getByRole("button", { name: "Appeal this standing" }));
    await expectNoA11yViolations(document.body);
  });
});
