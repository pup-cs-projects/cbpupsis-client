import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type {
  GradeDistributionReport,
  RetentionReport,
  StandingReport,
} from "@cbpupsis/shared/reports";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import type { AcademicReportsSource } from "./academicDataSource";
import type { ReportsDataSource } from "./dataSource";
import { ReportsPage } from "./ReportsPage";

const TERM = "30000000-0000-4000-8000-000000000001";
const COURSE = "40000000-0000-4000-8000-000000000001";

const grades: GradeDistributionReport = {
  termId: TERM,
  courseId: COURSE,
  courseCode: "COMP 101",
  courseTitle: "Programming",
  marks: ["1.00", "3.00", "5.00", "INC"],
  sections: [
    {
      sectionId: "s1",
      sectionName: "BSCS 1-1",
      count: 7,
      suppressed: false,
      counts: { "1.00": 3, "3.00": 1, "5.00": 2, INC: 1 },
      mean: "2.71",
      passRate: "57.14",
    },
    {
      sectionId: "s2",
      sectionName: "BSCS 1-2",
      count: null,
      suppressed: true,
      counts: null,
      mean: null,
      passRate: null,
    },
  ],
};
const standing: StandingReport = {
  termId: TERM,
  programCode: null,
  tiers: ["GOOD_STANDING", "PROBATION"],
  rows: [
    {
      programCode: "BSCS",
      programName: "Computer Science",
      yearLevel: 1,
      count: 12,
      suppressed: false,
      tiers: { GOOD_STANDING: 10, PROBATION: 2 },
    },
    {
      programCode: "BSCS",
      programName: "Computer Science",
      yearLevel: 4,
      count: null,
      suppressed: true,
      tiers: null,
    },
  ],
};
const retention: RetentionReport = {
  entryYear: 2023,
  cohortSize: 40,
  suppressed: false,
  terms: [
    { termId: TERM, academicYear: "2023-2024", semester: "FIRST", enrolled: 38 },
    {
      termId: "30000000-0000-4000-8000-000000000002",
      academicYear: "2023-2024",
      semester: "SECOND",
      enrolled: 35,
    },
  ],
  shifted: 1,
  dropped: 3,
  graduated: 0,
};

function academicSource(overrides: Partial<AcademicReportsSource> = {}): AcademicReportsSource {
  return {
    terms: vi.fn(() => Promise.resolve([{ id: TERM, label: "2026-2027 First Semester" }])),
    courses: vi.fn(() => Promise.resolve([{ id: COURSE, label: "COMP 101: Programming" }])),
    gradeDistribution: vi.fn(() => Promise.resolve(grades)),
    exportGradeDistribution: vi.fn(() => Promise.resolve(new Blob(["a"]))),
    standing: vi.fn(() => Promise.resolve(standing)),
    exportStanding: vi.fn(() => Promise.resolve(new Blob(["a"]))),
    retention: vi.fn(() => Promise.resolve(retention)),
    exportRetention: vi.fn(() => Promise.resolve(new Blob(["a"]))),
    ...overrides,
  };
}

const enrollmentSource: ReportsDataSource = {
  terms: vi.fn(() => Promise.resolve([])),
  enrollment: vi.fn(() => Promise.resolve({ rows: [], total: 0 })),
  exportEnrollment: vi.fn(() => Promise.resolve(new Blob([]))),
};

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(async () => {
  cleanup();
  await session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openPage(
  position: string,
  source: AcademicReportsSource = academicSource(),
  entry = "/reports?tab=academic",
) {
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
    history: createMemoryHistory({ initialEntries: [entry] }),
    extraRoutes: (root) => [
      createRoute({
        getParentRoute: () => root,
        path: "/reports",
        component: () => <ReportsPage dataSource={enrollmentSource} academicSource={source} />,
      }),
    ],
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    ...render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
    source,
    user: userEvent.setup(),
  };
}

async function generateGrades(view: ReturnType<typeof openPage>) {
  await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
  await view.user.selectOptions(await screen.findByLabelText("Course *"), COURSE);
  await view.user.click(screen.getByRole("button", { name: "Generate report" }));
  await screen.findByRole("table");
}

describe("Reports page, Academic tab (US-RPT-002)", () => {
  it.each([
    ["chairperson", "Students in your department"],
    ["dean", "Students in your college"],
    ["registrar", "All students"],
  ])("AC-RPT-002.5: %s sees the Academic tab with their own scope", async (position, scope) => {
    openPage(position);
    expect(await screen.findByRole("tab", { name: "Academic" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "Enrollment" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(screen.getByText(new RegExp(scope))).toBeInTheDocument();
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Reports" })[0]!);
    expect(await screen.findByRole("link", { name: "Academic" })).toHaveAttribute(
      "href",
      "/reports?tab=academic",
    );
  });

  it("AC-RPT-002.5: finance gets no Academic tab, and a direct visit is refused", async () => {
    const { source } = openPage("finance");
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Academic" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Reports" })[0]!);
    expect(screen.queryByRole("link", { name: "Academic" })).not.toBeInTheDocument();
    expect(source.terms).not.toHaveBeenCalled();
    expect(source.gradeDistribution).not.toHaveBeenCalled();
  });

  it("switches tabs with the arrow keys", async () => {
    const view = openPage("registrar", academicSource(), "/reports");
    const enrollment = await screen.findByRole("tab", { name: "Enrollment" });
    expect(enrollment).toHaveAttribute("aria-selected", "true");
    enrollment.focus();
    await view.user.keyboard("{ArrowRight}");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Academic" })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect(screen.getByRole("tab", { name: "Academic" })).toHaveFocus();
  });

  it("AC-RPT-002.1: grade distribution shows a chart and a table with mean and pass rate", async () => {
    const view = openPage("chairperson");
    await generateGrades(view);
    expect(view.source.gradeDistribution).toHaveBeenLastCalledWith(
      { termId: TERM, courseId: COURSE },
      expect.anything(),
    );
    const row = screen.getByRole("row", { name: /BSCS 1-1/ });
    expect(within(row).getByText("2.71")).toBeInTheDocument();
    expect(within(row).getByText("57.14%")).toBeInTheDocument();
    expect(screen.getByTestId("grade-chart")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("The table below lists the same numbers.")).toBeInTheDocument();
  });

  it("AC-RPT-002.6: a suppressed section shows fewer than 5 students, never 0", async () => {
    const view = openPage("dean");
    await generateGrades(view);
    const row = screen.getByRole("row", { name: /BSCS 1-2/ });
    expect(within(row).getByText("Fewer than 5 students")).toBeInTheDocument();
    expect(within(row).queryByText("0")).not.toBeInTheDocument();
  });

  it("AC-RPT-002.2, AC-RPT-002.6: standing shows tier counts per year level", async () => {
    const view = openPage("registrar");
    await view.user.click(await screen.findByRole("radio", { name: "Standing" }));
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.type(screen.getByLabelText("Program code"), "BSCS");
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByRole("table");
    expect(view.source.standing).toHaveBeenLastCalledWith(
      { termId: TERM, programCode: "BSCS" },
      expect.anything(),
    );
    const year1 = screen.getByRole("row", { name: /BSCS Year 1/ });
    expect(within(year1).getByText("10")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Probation" })).toBeInTheDocument();
    const year4 = screen.getByRole("row", { name: /BSCS Year 4/ });
    expect(within(year4).getByText("Fewer than 5 students")).toBeInTheDocument();
  });

  it("AC-RPT-002.3: retention lists each later term for an entry year", async () => {
    const view = openPage("registrar");
    await view.user.click(await screen.findByRole("radio", { name: "Retention" }));
    await view.user.type(screen.getByLabelText("Entry year *"), "2023");
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByRole("table");
    expect(view.source.retention).toHaveBeenLastCalledWith(
      { entryYear: "2023" },
      expect.anything(),
    );
    expect(screen.getByRole("rowheader", { name: "2023-2024 First semester" })).toBeInTheDocument();
    expect(screen.getByText("38")).toBeInTheDocument();
    expect(screen.getByText("Dropped").nextSibling).toHaveTextContent("3");
  });

  it("AC-RPT-002.3, AC-RPT-002.6: a suppressed cohort shows no numbers", async () => {
    const view = openPage(
      "registrar",
      academicSource({
        retention: vi.fn(() =>
          Promise.resolve({
            ...retention,
            cohortSize: null,
            suppressed: true,
            terms: retention.terms.map((t) => ({ ...t, enrolled: null })),
            shifted: null,
            dropped: null,
            graduated: null,
          }),
        ),
      }),
    );
    await view.user.click(await screen.findByRole("radio", { name: "Retention" }));
    await view.user.type(screen.getByLabelText("Entry year *"), "2023");
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByRole("table");
    expect(screen.getAllByText("Fewer than 5 students")).toHaveLength(6);
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("rejects an entry year that is not four digits", async () => {
    const view = openPage("registrar");
    await view.user.click(await screen.findByRole("radio", { name: "Retention" }));
    await view.user.type(screen.getByLabelText("Entry year *"), "23");
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText(/four-digit entry year/)).toBeInTheDocument();
    expect(view.source.retention).not.toHaveBeenCalled();
  });

  it.each(["csv", "pdf"] as const)(
    "AC-RPT-002.4: Export %s downloads the grade distribution shown",
    async (format) => {
      const createObjectURL = vi.fn(() => "blob:report");
      vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
      const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
      const view = openPage("registrar");
      await generateGrades(view);
      await view.user.click(
        screen.getByRole("button", {
          name: `Export ${format.toUpperCase()}, grade distribution report`,
        }),
      );
      await waitFor(() =>
        expect(view.source.exportGradeDistribution).toHaveBeenCalledWith(
          { termId: TERM, courseId: COURSE },
          format,
        ),
      );
      await waitFor(() => expect(click).toHaveBeenCalled());
    },
  );

  it("AC-RPT-002.4: shows the API's refusal when an export fails", async () => {
    const source = academicSource({
      exportStanding: vi.fn(() =>
        Promise.reject(new ApiError(400, "INVALID_INPUT", { detail: "Unknown export format" })),
      ),
    });
    const view = openPage("registrar", source);
    await view.user.click(await screen.findByRole("radio", { name: "Standing" }));
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByRole("table");
    await view.user.click(screen.getByRole("button", { name: "Export CSV, standing report" }));
    expect(await screen.findByText(/Check the filters/)).toBeInTheDocument();
  });

  it("shows an empty state when a course has no finalized grades", async () => {
    const view = openPage(
      "registrar",
      academicSource({
        gradeDistribution: vi.fn(() => Promise.resolve({ ...grades, sections: [] })),
      }),
    );
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.selectOptions(await screen.findByLabelText("Course *"), COURSE);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText(/No finalized grades match/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/ })).toBeDisabled();
  });

  it("shows loading, then an error with the request id, and retries", async () => {
    let calls = 0;
    const view = openPage(
      "registrar",
      academicSource({
        gradeDistribution: vi.fn(() =>
          ++calls === 1
            ? Promise.reject(new ApiError(500, "INTERNAL_ERROR", { requestId: "req-7" }))
            : Promise.resolve(grades),
        ),
      }),
    );
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.selectOptions(await screen.findByLabelText("Course *"), COURSE);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("Request ID: req-7")).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry report" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("requires a term and a course", async () => {
    const view = openPage("registrar");
    await view.user.click(await screen.findByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("Choose a term.")).toBeInTheDocument();
    expect(screen.getByText("Choose a course.")).toBeInTheDocument();
    expect(view.source.gradeDistribution).not.toHaveBeenCalled();
  });

  it("hides the tab and refuses when the API answers AUTH_INSUFFICIENT_ROLE", async () => {
    const view = openPage(
      "dean",
      academicSource({
        gradeDistribution: vi.fn(() => Promise.reject(new ApiError(403, "AUTH_INSUFFICIENT_ROLE"))),
      }),
    );
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.selectOptions(await screen.findByLabelText("Course *"), COURSE);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Academic" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Enrollment" })).toBeInTheDocument();
  });

  it("has no axe violations with a generated report", async () => {
    const view = openPage("registrar");
    await generateGrades(view);
    expect(
      (await axe.run(view.container, { rules: { "color-contrast": { enabled: false } } }))
        .violations,
    ).toEqual([]);
  });
});
