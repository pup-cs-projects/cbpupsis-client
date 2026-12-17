import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { createAdminReportsApi } from "./admin";

const api = createAdminReportsApi(createApiClient("http://api.test/api/v1"));
const termId = "30000000-0000-4000-8000-000000000001";
const courseId = "40000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function calledUrl(fetch: ReturnType<typeof stubFetch>) {
  return new URL(String(fetch.mock.calls[0]![0]));
}

describe("admin academic report API (US-RPT-002)", () => {
  it("AC-RPT-002.1, AC-RPT-002.6: reads sections, keeping a suppressed one's nulls", async () => {
    const fetch = stubFetch(
      Response.json({
        termId,
        courseId,
        courseCode: "COMP 101",
        courseTitle: "Programming",
        marks: ["1.00", "5.00"],
        sections: [
          {
            sectionId: "s1",
            sectionName: "BSCS 1-1",
            count: 7,
            suppressed: false,
            counts: { "1.00": 4, "5.00": 3 },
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
      }),
    );
    const report = await api.gradeDistribution("token", { termId, courseId });
    expect(report.sections[0]).toMatchObject({ count: 7, mean: "2.71", passRate: "57.14" });
    expect(report.sections[1]).toMatchObject({ count: null, suppressed: true, counts: null });
    const url = calledUrl(fetch);
    expect(url.pathname).toBe("/api/v1/admin/reports/grade-distribution");
    expect(Object.fromEntries(url.searchParams)).toEqual({ termId, courseId });
  });

  it("AC-RPT-002.2: reads standing rows and leaves out a blank program", async () => {
    const fetch = stubFetch(
      Response.json({
        termId,
        programCode: null,
        tiers: ["GOOD_STANDING"],
        rows: [
          {
            programCode: "BSCS",
            programName: "Computer Science",
            yearLevel: 1,
            count: 9,
            suppressed: false,
            tiers: { GOOD_STANDING: 9 },
          },
        ],
      }),
    );
    const report = await api.standing("token", { termId, programCode: " " });
    expect(report.rows[0]!.tiers).toEqual({ GOOD_STANDING: 9 });
    expect(Object.fromEntries(calledUrl(fetch).searchParams)).toEqual({ termId });
  });

  it("AC-RPT-002.3: reads a retention cohort", async () => {
    const fetch = stubFetch(
      Response.json({
        entryYear: 2023,
        cohortSize: 40,
        suppressed: false,
        terms: [{ termId, academicYear: "2023-2024", semester: "FIRST", enrolled: 38 }],
        shifted: 1,
        dropped: 2,
        graduated: 0,
      }),
    );
    const report = await api.retention("token", { entryYear: "2023" });
    expect(report).toMatchObject({ entryYear: 2023, cohortSize: 40, dropped: 2 });
    expect(calledUrl(fetch).pathname).toBe("/api/v1/admin/reports/retention");
  });

  it("AC-RPT-002.4: exports with the same filters and the chosen format", async () => {
    const fetch = stubFetch(new Response("a,b\n", { status: 200 }));
    const blob = await api.exportStanding("token", { termId, programCode: "BSCS" }, "pdf");
    expect(blob).toBeInstanceOf(Blob);
    const url = calledUrl(fetch);
    expect(url.pathname).toBe("/api/v1/admin/reports/standing/export");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      termId,
      programCode: "BSCS",
      format: "pdf",
    });
  });

  it("rejects a pass rate that is not a decimal string", async () => {
    stubFetch(
      Response.json({
        termId,
        courseId,
        courseCode: "C",
        courseTitle: "T",
        marks: [],
        sections: [
          {
            sectionId: "s1",
            sectionName: "S",
            count: 5,
            suppressed: false,
            counts: {},
            mean: null,
            passRate: 57.1,
          },
        ],
      }),
    );
    await expect(api.gradeDistribution("token", { termId, courseId })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});
