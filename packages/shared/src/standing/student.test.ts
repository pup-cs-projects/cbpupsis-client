import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { createStudentStandingApi } from "./student";

const api = createStudentStandingApi(createApiClient("http://api.test/api/v1"));
const TERM_ID = "30000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const appeal = {
  appealId: "40000000-0000-4000-8000-000000000001",
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
  academicTermId: TERM_ID,
  term: "2025-2026 Second Semester",
  currentStanding: "Probation",
  reason: "Medical absence.",
  state: "PENDING_REVIEW",
  remarks: null,
  reviewedBy: null,
  resolvedAt: null,
  createdAt: "2026-07-01T02:00:00Z",
};

describe("student standing API (US-ACAD-001)", () => {
  it("AC-ACAD-001.4: reads the stored tier, reduction, and two-place deficiency", async () => {
    const fetch = stubFetch(
      Response.json({
        standing: "Probation",
        unitReduction: 6,
        deficiencyPercentage: "40.5",
        computedAt: "2026-06-30T02:00:00Z",
        consequence: "Academic probation.",
        academicTermId: TERM_ID,
        term: "2025-2026 Second Semester",
      }),
    );
    expect(await api.standing("token")).toEqual({
      standing: "Probation",
      unitReduction: 6,
      deficiencyPercentage: "40.50",
      computedAt: "2026-06-30T02:00:00Z",
      consequence: "Academic probation.",
      academicTermId: TERM_ID,
      term: "2025-2026 Second Semester",
      appealAvailable: true,
    });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe("/api/v1/student/standing");
  });

  it("AC-ACAD-001.8: keeps a missing deficiency as null, never 0", async () => {
    stubFetch(
      Response.json({
        standing: "Good Standing",
        unitReduction: 0,
        deficiencyPercentage: null,
        consequence: "No academic restrictions or unit reduction.",
      }),
    );
    const standing = await api.standing("token");
    expect(standing.deficiencyPercentage).toBeNull();
    expect(standing.academicTermId).toBeNull();
  });

  it("AC-ACAD-001.10: offers an appeal only for a restricting tier, or as the API's flag says", async () => {
    const base = { unitReduction: 0, deficiencyPercentage: "10.00", consequence: "x" };
    stubFetch(Response.json({ ...base, standing: "Warning Level 1" }));
    expect((await api.standing("token")).appealAvailable).toBe(false);
    stubFetch(Response.json({ ...base, standing: "Warning Level 2" }));
    expect((await api.standing("token")).appealAvailable).toBe(true);
    stubFetch(Response.json({ ...base, standing: "Probation", appealAvailable: false }));
    expect((await api.standing("token")).appealAvailable).toBe(false);
  });

  it("AC-ACAD-001.10: files an appeal with the term and reason as JSON", async () => {
    const fetch = stubFetch(Response.json(appeal, { status: 201 }));
    const created = await api.appeal("token", { term: TERM_ID, reason: "Medical absence." });
    expect(created.state).toBe("PENDING_REVIEW");
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).pathname).toBe("/api/v1/student/standing-appeals");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ term: TERM_ID, reason: "Medical absence." });
  });

  it("AC-ACAD-001.10: surfaces ACAD_APPEAL_ALREADY_OPEN as the error code", async () => {
    stubFetch(
      Response.json(
        { status: 409, message: "Conflict", detail: "Open", code: "ACAD_APPEAL_ALREADY_OPEN" },
        { status: 409 },
      ),
    );
    await expect(api.appeal("token", { term: TERM_ID, reason: "x" })).rejects.toMatchObject({
      status: 409,
      code: "ACAD_APPEAL_ALREADY_OPEN",
    });
  });

  it("lists the student's appeals and rejects an unknown state", async () => {
    stubFetch(Response.json([appeal]));
    expect(await api.appeals("token")).toHaveLength(1);
    stubFetch(Response.json([{ ...appeal, state: "APPROVED" }]));
    await expect(api.appeals("token")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
