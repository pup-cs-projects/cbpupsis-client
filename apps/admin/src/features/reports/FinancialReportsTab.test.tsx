import { createPortalRouter } from "@cbpupsis/account";
import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type { CollectionsReport, RevenueReport } from "@cbpupsis/shared/reports";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRoute, RouterProvider } from "@tanstack/react-router";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { account, session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import type { ReportsDataSource } from "./dataSource";
import type { FinancialReportsSource } from "./financialDataSource";
import { ReportsPage } from "./ReportsPage";

const TERM = "30000000-0000-4000-8000-000000000001";
const TERM2 = "30000000-0000-4000-8000-000000000002";
const PROGRAM = "50000000-0000-4000-8000-000000000001";
const PROGRAM2 = "50000000-0000-4000-8000-000000000002";

const collections: CollectionsReport = {
  termId: TERM,
  academicYear: "2026-2027",
  semester: "FIRST",
  programs: [
    {
      programId: PROGRAM,
      programCode: "BSCS",
      programName: "Computer Science",
      assessed: "1250000.00",
      fheCovered: "1000000.00",
      collected: "161225.50",
      outstanding: "88774.50",
      collectionRate: "64.49",
    },
    {
      programId: PROGRAM2,
      programCode: "BSIT",
      programName: "Information Technology",
      assessed: "500000.00",
      fheCovered: "500000.00",
      collected: "0.00",
      outstanding: "0.00",
      collectionRate: null,
    },
  ],
  overall: {
    assessed: "1750000.00",
    fheCovered: "1500000.00",
    collected: "161225.50",
    outstanding: "88774.50",
    collectionRate: "64.49",
  },
};
const revenue: RevenueReport = {
  fromTermId: TERM,
  toTermId: TERM2,
  feeTypes: ["TUITION", "LAB"],
  rows: [
    {
      termId: TERM,
      academicYear: "2026-2027",
      semester: "FIRST",
      programId: PROGRAM,
      programCode: "BSCS",
      programName: "Computer Science",
      feeType: "TUITION",
      collected: "120000.00",
    },
    {
      termId: TERM,
      academicYear: "2026-2027",
      semester: "FIRST",
      programId: PROGRAM,
      programCode: "BSCS",
      programName: "Computer Science",
      feeType: "LAB",
      collected: "4500.25",
    },
  ],
  collected: "124500.25",
};

function financialSource(overrides: Partial<FinancialReportsSource> = {}): FinancialReportsSource {
  return {
    terms: vi.fn(() =>
      Promise.resolve([
        { id: TERM, label: "2026-2027 First semester" },
        { id: TERM2, label: "2026-2027 Second semester" },
      ]),
    ),
    collections: vi.fn(() => Promise.resolve(collections)),
    exportCollections: vi.fn(() => Promise.resolve(new Blob(["a"]))),
    revenue: vi.fn(() => Promise.resolve(revenue)),
    exportRevenue: vi.fn(() => Promise.resolve(new Blob(["a"]))),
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
  source: FinancialReportsSource = financialSource(),
  entry = "/reports?tab=financial",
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
        component: () => <ReportsPage dataSource={enrollmentSource} financialSource={source} />,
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

async function generateCollections(view: ReturnType<typeof openPage>) {
  await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
  await view.user.click(screen.getByRole("button", { name: "Generate report" }));
  await screen.findByRole("table");
}

describe("Reports page, Financial tab (US-RPT-003)", () => {
  it("AC-RPT-003.4: finance sees only the Financial tab, opened from the sidebar link", async () => {
    openPage("finance", financialSource(), "/reports");
    expect(await screen.findByRole("tab", { name: "Financial" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.queryByRole("tab", { name: "Enrollment" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Reports" })[0]!);
    expect(await screen.findByRole("link", { name: "Financial" })).toHaveAttribute(
      "href",
      "/reports?tab=financial",
    );
  });

  it.each(["registrar", "dean", "chairperson"])(
    "AC-RPT-003.4: %s gets no Financial tab, and a direct visit is refused",
    async (position) => {
      const { source } = openPage(position);
      expect(
        await screen.findByText("This page is not available to your role."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("tab", { name: "Financial" })).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Enrollment" })).toBeInTheDocument();
      await userEvent.setup().click(screen.getAllByRole("button", { name: "Reports" })[0]!);
      expect(screen.queryByRole("link", { name: "Financial" })).not.toBeInTheDocument();
      expect(source.terms).not.toHaveBeenCalled();
      expect(source.collections).not.toHaveBeenCalled();
    },
  );

  it("AC-RPT-003.1: collections per program show pesos with two decimals and the rate", async () => {
    const view = openPage("finance");
    await generateCollections(view);
    expect(view.source.collections).toHaveBeenLastCalledWith({ termId: TERM }, expect.anything());
    const row = screen.getByRole("row", { name: /BSCS/ });
    expect(within(row).getByText("₱1,250,000.00")).toBeInTheDocument();
    expect(within(row).getByText("₱1,000,000.00")).toBeInTheDocument();
    expect(within(row).getByText("₱161,225.50")).toBeInTheDocument();
    expect(within(row).getByText("₱88,774.50")).toBeInTheDocument();
    expect(within(row).getByText("64.49%")).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "All programs" })).toBeInTheDocument();
  });

  it("AC-RPT-003.1: a null collection rate says nothing is owed, not 0%", async () => {
    const view = openPage("finance");
    await generateCollections(view);
    const row = screen.getByRole("row", { name: /BSIT/ });
    expect(within(row).getByText("None owed")).toBeInTheDocument();
    expect(within(row).queryByText("0.00%")).not.toBeInTheDocument();
  });

  it("AC-RPT-003.2: revenue lists each term, program, and fee type over a range", async () => {
    const view = openPage("finance");
    await view.user.click(await screen.findByRole("radio", { name: "Revenue" }));
    await view.user.selectOptions(await screen.findByLabelText("From term *"), TERM);
    await view.user.selectOptions(screen.getByLabelText("To term *"), TERM2);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByRole("table");
    expect(view.source.revenue).toHaveBeenLastCalledWith(
      { fromTermId: TERM, toTermId: TERM2 },
      expect.anything(),
    );
    const lab = screen.getByRole("row", { name: /Laboratory/ });
    expect(within(lab).getByText("₱4,500.25")).toBeInTheDocument();
    expect(within(lab).getByText("2026-2027 First semester")).toBeInTheDocument();
    expect(screen.getByText("₱124,500.25")).toBeInTheDocument();
  });

  it("AC-RPT-003.2: names the API's refusal of a backwards range", async () => {
    const view = openPage(
      "finance",
      financialSource({
        revenue: vi.fn(() =>
          Promise.reject(
            new ApiError(400, "INVALID_INPUT", {
              detail: "fromTermId must not start after toTermId",
            }),
          ),
        ),
      }),
    );
    await view.user.click(await screen.findByRole("radio", { name: "Revenue" }));
    await view.user.selectOptions(await screen.findByLabelText("From term *"), TERM2);
    await view.user.selectOptions(screen.getByLabelText("To term *"), TERM);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText(/must not start after toTermId/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry report" })).toBeInTheDocument();
  });

  it.each(["csv", "pdf"] as const)(
    "AC-RPT-003.3: Export %s downloads the collections report shown",
    async (format) => {
      const createObjectURL = vi.fn(() => "blob:report");
      vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
      const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
      const view = openPage("finance");
      await generateCollections(view);
      await view.user.click(
        screen.getByRole("button", {
          name: `Export ${format.toUpperCase()}, collections report`,
        }),
      );
      await waitFor(() =>
        expect(view.source.exportCollections).toHaveBeenCalledWith({ termId: TERM }, format),
      );
      await waitFor(() => expect(click).toHaveBeenCalled());
    },
  );

  it("AC-RPT-003.3: Export CSV downloads the revenue report shown", async () => {
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: vi.fn(() => "blob:r"), revokeObjectURL: vi.fn() }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const view = openPage("finance");
    await view.user.click(await screen.findByRole("radio", { name: "Revenue" }));
    await view.user.selectOptions(await screen.findByLabelText("From term *"), TERM);
    await view.user.selectOptions(screen.getByLabelText("To term *"), TERM2);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByRole("table");
    await view.user.click(screen.getByRole("button", { name: "Export CSV, revenue report" }));
    await waitFor(() =>
      expect(view.source.exportRevenue).toHaveBeenCalledWith(
        { fromTermId: TERM, toTermId: TERM2 },
        "csv",
      ),
    );
  });

  it("shows an empty state when the term has no assessments", async () => {
    const view = openPage(
      "finance",
      financialSource({
        collections: vi.fn(() => Promise.resolve({ ...collections, programs: [] })),
      }),
    );
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText(/No assessments match/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export CSV/ })).toBeDisabled();
  });

  it("shows an error with the request id and retries", async () => {
    let calls = 0;
    const view = openPage(
      "finance",
      financialSource({
        collections: vi.fn(() =>
          ++calls === 1
            ? Promise.reject(new ApiError(500, "INTERNAL_ERROR", { requestId: "req-9" }))
            : Promise.resolve(collections),
        ),
      }),
    );
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("Request ID: req-9")).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry report" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("requires both ends of the term range", async () => {
    const view = openPage("finance");
    await view.user.click(await screen.findByRole("radio", { name: "Revenue" }));
    await view.user.selectOptions(await screen.findByLabelText("From term *"), TERM);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("Choose a term.")).toBeInTheDocument();
    expect(view.source.revenue).not.toHaveBeenCalled();
  });

  it("refuses the page when the API answers AUTH_INSUFFICIENT_ROLE", async () => {
    const view = openPage(
      "finance",
      financialSource({
        collections: vi.fn(() => Promise.reject(new ApiError(403, "AUTH_INSUFFICIENT_ROLE"))),
      }),
    );
    await view.user.selectOptions(await screen.findByLabelText("Term *"), TERM);
    await view.user.click(screen.getByRole("button", { name: "Generate report" }));
    expect(await screen.findByText("This page is not available to your role.")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("has no axe violations with a generated report", async () => {
    const view = openPage("finance");
    await generateCollections(view);
    expect(
      (await axe.run(view.container, { rules: { "color-contrast": { enabled: false } } }))
        .violations,
    ).toEqual([]);
  });
});
