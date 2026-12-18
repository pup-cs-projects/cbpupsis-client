import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type { GradeAppeal } from "@cbpupsis/shared/forms/grade-appeals";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";
import { gradeAppealDataSource } from "./useGradeAppeals";

const APPEAL_ID = "50000000-0000-4000-8000-000000000001";
const SECTION_ID = "60000000-0000-4000-8000-000000000001";
const FORM_PATH = `/forms/grade-appeal?sectionId=${SECTION_ID}&course=COMP%20016%20Web%20Development&mark=3.00`;

const appeal: GradeAppeal = {
  appealId: APPEAL_ID,
  sectionId: SECTION_ID,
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
  evidenceSize: 1024,
  correctionOfEntryRequired: false,
};

function apiError(status: number, code: string, details: Record<string, unknown> = {}) {
  return new ApiError(status, code, { detail: "API wording.", details });
}

function openPage(path = FORM_PATH, routes: Parameters<typeof mockApi>[0] = {}) {
  signInDirectly();
  mockApi({ [ME_ROUTE]: { status: 200, body: me }, ...routes });
  renderApp(path);
  return userEvent.setup();
}

const pdf = () => new File(["%PDF-1.4"], "proof.pdf", { type: "application/pdf" });

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, file: File = pdf()) {
  await user.type(
    await screen.findByLabelText("Detailed explanation (required)"),
    "My final project was not counted.",
  );
  await user.upload(screen.getByLabelText("Supporting evidence (required)"), file);
  await user.click(screen.getByRole("button", { name: "Submit appeal" }));
}

afterEach(() => {
  session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

type Course = Record<string, unknown>;

function course(code: string, sectionId: string, overrides: Course = {}): Course {
  return {
    course_id: `course-${code}`,
    enrollment_id: `enrollment-${code}`,
    section_id: sectionId,
    code,
    title: "Web Development",
    units: "3.0",
    final_grade: "3.00",
    status: "Passed",
    posted_at: "2025-01-10T02:00:00Z",
    ...overrides,
  };
}

/** My Grades with one term holding `courses`. */
function gradesRoutes(courses: Course[]): Parameters<typeof mockApi>[0] {
  return {
    "GET /student/transcript": {
      status: 200,
      body: {
        student: { student_number: "2024-00456-MN-0" },
        terms: [
          {
            term: { id: "term-1", academic_year: "2024-2025", semester: "first" },
            courses,
            gwa: "3.00",
            completed: true,
          },
        ],
        cumulative_gwa: "3.00",
        total_units_earned: "3.0",
      },
    },
    "GET /student/grades": {
      status: 200,
      body: {
        term: { id: "term-1", academic_year: "2024-2025", semester: "first" },
        academic_standing: "Good Standing",
      },
    },
  };
}

describe("My Grades: Initiate Grade Appeal (US-FORM-002)", () => {
  it("with one posted grade, opens the form for that grade", async () => {
    const user = openPage("/grades", gradesRoutes([course("COMP 016", SECTION_ID)]));
    const link = await screen.findByRole("link", { name: "Initiate Grade Appeal: COMP 016" });
    expect(link).toHaveAccessibleDescription(/moves to the Department Chair/);
    expect(screen.queryByText(/appeal window/i)).not.toBeInTheDocument();
    await user.click(link);
    const form = await screen.findByRole("form", { name: "Grade appeal" });
    expect(form).toHaveTextContent("COMP 016 Web Development");
  });

  it("with several posted grades, points to the table's Appeal this grade links", async () => {
    openPage(
      "/grades",
      gradesRoutes([
        course("COMP 016", SECTION_ID),
        course("COMP 017", "60000000-0000-4000-8000-000000000002"),
      ]),
    );
    const link = await screen.findByRole("link", {
      name: "Initiate Grade Appeal: choose a grade in the table",
    });
    expect(link).toHaveAttribute("href", "#term-term-1-grades");
    expect(document.getElementById("term-term-1-grades")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: /^Appeal this grade: / })).toHaveLength(2);
  });

  it("without a section on the grade, offers no appeal", async () => {
    openPage("/grades", gradesRoutes([course("COMP 016", "", { section_id: null })]));
    expect(await screen.findByText("No posted grades to appeal in this term.")).toBeVisible();
    expect(screen.queryByRole("link", { name: /Grade Appeal|Appeal this grade/ })).toBeNull();
  });
});

describe("GradeAppealPage (US-FORM-002)", () => {
  it("AC-FORM-002.1: a posted grade on My Grades opens the form with course and mark filled in", async () => {
    const user = openPage("/grades", {
      "GET /student/transcript": {
        status: 200,
        body: {
          student: { student_number: "2024-00456-MN-0" },
          terms: [
            {
              term: { id: "term-1", academic_year: "2024-2025", semester: "first" },
              courses: [
                {
                  course_id: "course-1",
                  enrollment_id: "enrollment-1",
                  section_id: SECTION_ID,
                  code: "COMP 016",
                  title: "Web Development",
                  units: "3.0",
                  final_grade: "3.00",
                  status: "Passed",
                  posted_at: "2025-01-10T02:00:00Z",
                },
              ],
              gwa: "3.00",
              completed: true,
            },
          ],
          cumulative_gwa: "3.00",
          total_units_earned: "3.0",
        },
      },
      "GET /student/grades": {
        status: 200,
        body: {
          term: { id: "term-1", academic_year: "2024-2025", semester: "first" },
          academic_standing: "Good Standing",
        },
      },
    });
    await user.click(await screen.findByRole("link", { name: "Appeal this grade: COMP 016" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Grade Appeal Form" }),
    ).toBeInTheDocument();
    const form = screen.getByRole("form", { name: "Grade appeal" });
    expect(form).toHaveTextContent("COMP 016 Web Development");
    expect(form).toHaveTextContent("3.00");
  });

  it("AC-FORM-002.2: a reason and a file submit and show Pending Review", async () => {
    const file = vi.spyOn(gradeAppealDataSource, "file").mockResolvedValue(appeal);
    const user = openPage();
    await fillAndSubmit(user);
    expect(
      await screen.findByText("Grade appeal submitted. Status: Pending Review."),
    ).toBeVisible();
    expect(file).toHaveBeenCalledWith(
      expect.objectContaining({
        sectionId: SECTION_ID,
        reason: "My final project was not counted.",
        file: expect.any(File),
      }),
    );
    const summary = screen.getByRole("region", { name: "Your grade appeal" });
    expect(summary).toHaveTextContent("Pending Review");
    await expectNoA11yViolations(document.body);
  });

  it("AC-FORM-002.2: the chosen reason leads the reason sent", async () => {
    const file = vi.spyOn(gradeAppealDataSource, "file").mockResolvedValue(appeal);
    const user = openPage();
    await user.selectOptions(
      await screen.findByLabelText("Primary reason for appeal (optional)"),
      "Data entry error: the grade looks entered incorrectly",
    );
    await fillAndSubmit(user);
    await screen.findByText("Grade appeal submitted. Status: Pending Review.");
    expect(file.mock.calls[0]![0].reason).toBe(
      "Data entry error: the grade looks entered incorrectly.\n\nMy final project was not counted.",
    );
  });

  it("AC-FORM-002.4: a 413 FILE_TOO_LARGE shows the message next to the file field", async () => {
    vi.spyOn(gradeAppealDataSource, "file").mockRejectedValue(
      apiError(413, "FILE_TOO_LARGE", { field: "file", maxBytes: 5242880 }),
    );
    const user = openPage();
    await fillAndSubmit(user);
    const input = screen.getByLabelText("Supporting evidence (required)");
    await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"));
    expect(input).toHaveAccessibleDescription(expect.stringContaining("API wording."));
  });

  it("AC-FORM-002.4: a 415 UNSUPPORTED_MEDIA_TYPE shows the message next to the file field", async () => {
    vi.spyOn(gradeAppealDataSource, "file").mockRejectedValue(
      apiError(415, "UNSUPPORTED_MEDIA_TYPE", { field: "file" }),
    );
    const user = openPage();
    await fillAndSubmit(user);
    const input = screen.getByLabelText("Supporting evidence (required)");
    await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"));
    expect(input).toHaveAccessibleDescription(expect.stringContaining("API wording."));
  });

  it("AC-FORM-002.4: a 422 VALIDATION_ERROR on reason shows next to the reason", async () => {
    vi.spyOn(gradeAppealDataSource, "file").mockRejectedValue(
      apiError(422, "VALIDATION_ERROR", { field: "reason" }),
    );
    const user = openPage();
    await fillAndSubmit(user);
    const reason = screen.getByLabelText("Detailed explanation (required)");
    await waitFor(() => expect(reason).toHaveAttribute("aria-invalid", "true"));
    expect(reason).toHaveAccessibleDescription(expect.stringContaining("API wording."));
  });

  it("AC-FORM-002.4: refuses a file over 5 MB before uploading", async () => {
    const file = vi.spyOn(gradeAppealDataSource, "file");
    const user = openPage();
    const big = new File(["x"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 5 * 1024 * 1024 + 1 });
    await fillAndSubmit(user, big);
    expect(await screen.findByText("The file must be at most 5 MB.")).toBeVisible();
    expect(file).not.toHaveBeenCalled();
  });

  it("asks for a reason and a file before sending", async () => {
    const file = vi.spyOn(gradeAppealDataSource, "file");
    const user = openPage();
    await user.click(await screen.findByRole("button", { name: "Submit appeal" }));
    expect(screen.getByText("Explain why you are appealing this grade.")).toBeVisible();
    expect(screen.getByText(/Attach your evidence/)).toBeVisible();
    expect(file).not.toHaveBeenCalled();
  });

  it("AC-FORM-002.5: a 409 GRADE_APPEAL_ALREADY_OPEN links to the open appeal", async () => {
    vi.spyOn(gradeAppealDataSource, "file").mockRejectedValue(
      apiError(409, "GRADE_APPEAL_ALREADY_OPEN", { appealId: APPEAL_ID }),
    );
    const get = vi.spyOn(gradeAppealDataSource, "get").mockResolvedValue(appeal);
    const user = openPage();
    await fillAndSubmit(user);
    const link = await screen.findByRole("link", { name: "View your open appeal" });
    expect(link).toHaveAttribute("href", expect.stringContaining(`appealId=${APPEAL_ID}`));
    await user.click(link);
    expect(await screen.findByRole("region", { name: "Your grade appeal" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(APPEAL_ID, expect.anything());
  });

  it("AC-FORM-002.8: an approved appeal says to file a Correction of Entry", async () => {
    vi.spyOn(gradeAppealDataSource, "get").mockResolvedValue({
      ...appeal,
      status: "APPROVED",
      remarks: "Project grade was missing.",
      decidedAt: "2026-07-10T02:00:00Z",
      correctionOfEntryRequired: true,
    });
    openPage(`/forms/grade-appeal?appealId=${APPEAL_ID}`);
    const summary = await screen.findByRole("region", { name: "Your grade appeal" });
    expect(summary).toHaveTextContent("Approved");
    expect(summary).toHaveTextContent("Project grade was missing.");
    expect(summary).toHaveTextContent("File a Correction of Entry to change the mark.");
    await expectNoA11yViolations(document.body);
  });

  it("never names the reviewer, and shows an escalated appeal as Pending Review", async () => {
    vi.spyOn(gradeAppealDataSource, "get").mockResolvedValue({
      ...appeal,
      status: "PENDING_CHAIR",
      escalatedAt: "2026-07-15T02:00:00Z",
    });
    openPage(`/forms/grade-appeal?appealId=${APPEAL_ID}`);
    const summary = await screen.findByRole("region", { name: "Your grade appeal" });
    expect(within(summary).getByText("Pending Review")).toBeVisible();
    expect(summary).not.toHaveTextContent(/chair|faculty/i);
  });

  it("shows loading, then an error with Retry", async () => {
    const get = vi
      .spyOn(gradeAppealDataSource, "get")
      .mockRejectedValueOnce(apiError(500, "INTERNAL"))
      .mockResolvedValueOnce(appeal);
    const user = openPage(`/forms/grade-appeal?appealId=${APPEAL_ID}`);
    expect(await screen.findByText("Loading your grade appeal")).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("region", { name: "Your grade appeal" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("without a grade chosen, points to My Grades", async () => {
    openPage("/forms/grade-appeal");
    expect(await screen.findByRole("link", { name: "My Grades" })).toBeInTheDocument();
  });
});
