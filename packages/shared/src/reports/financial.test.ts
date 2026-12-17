import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { createAdminReportsApi } from "./admin";

const api = createAdminReportsApi(createApiClient("http://api.test/api/v1"));
const termId = "30000000-0000-4000-8000-000000000001";
const toTermId = "30000000-0000-4000-8000-000000000002";
const programId = "50000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const figures = {
  assessed: "10000.00",
  fheCovered: "4000.00",
  collected: "3000.00",
  outstanding: "3000.00",
  collectionRate: "50.00",
};

describe("admin financial report API (US-RPT-003)", () => {
  it("AC-RPT-003.1: reads collections per program and keeps a null rate", async () => {
    const fetch = stubFetch(
      Response.json({
        termId,
        academicYear: "2026-2027",
        semester: "FIRST",
        programs: [{ programId, programCode: "BSCS", programName: "Computer Science", ...figures }],
        overall: { ...figures, collectionRate: null },
      }),
    );
    const report = await api.collections("token", { termId });
    expect(report.programs[0]).toMatchObject({ programCode: "BSCS", fheCovered: "4000.00" });
    expect(report.overall.collectionRate).toBeNull();
    const url = new URL(String(fetch.mock.calls[0]![0]));
    expect(url.pathname).toBe("/api/v1/admin/reports/collections");
    expect(Object.fromEntries(url.searchParams)).toEqual({ termId });
  });

  it("AC-RPT-003.2: reads revenue rows over a term range", async () => {
    const fetch = stubFetch(
      Response.json({
        fromTermId: termId,
        toTermId,
        feeTypes: ["TUITION"],
        rows: [
          {
            termId,
            academicYear: "2026-2027",
            semester: "FIRST",
            programId,
            programCode: "BSCS",
            programName: "Computer Science",
            feeType: "TUITION",
            collected: "1500.50",
          },
        ],
        collected: "1500.50",
      }),
    );
    const report = await api.revenue("token", { fromTermId: termId, toTermId });
    expect(report.rows[0]!.collected).toBe("1500.50");
    expect(Object.fromEntries(new URL(String(fetch.mock.calls[0]![0])).searchParams)).toEqual({
      fromTermId: termId,
      toTermId,
    });
  });

  it("AC-RPT-003.3: exports with the same filters and the chosen format", async () => {
    const fetch = stubFetch(new Response("a,b\n", { status: 200 }));
    await api.exportRevenue("token", { fromTermId: termId, toTermId }, "pdf");
    const url = new URL(String(fetch.mock.calls[0]![0]));
    expect(url.pathname).toBe("/api/v1/admin/reports/revenue/export");
    expect(url.searchParams.get("format")).toBe("pdf");
  });

  it("rejects an amount sent as a number", async () => {
    stubFetch(
      Response.json({
        termId,
        academicYear: "2026-2027",
        semester: "FIRST",
        programs: [],
        overall: { ...figures, collected: 3000 },
      }),
    );
    await expect(api.collections("token", { termId })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});
