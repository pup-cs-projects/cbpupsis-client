import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { createAdminStandingAppealsApi } from "./admin";

const api = createAdminStandingAppealsApi(createApiClient("http://api.test/api/v1"));
const APPEAL_ID = "40000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const appeal = {
  appealId: APPEAL_ID,
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
  academicTermId: "30000000-0000-4000-8000-000000000001",
  term: "2025-2026 Second Semester",
  currentStanding: "College Dropping",
  reason: "Medical absence.",
  state: "PENDING_REVIEW",
  remarks: "",
  createdAt: "2026-07-01T02:00:00Z",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  programCode: "BSCS",
  department: "Computer Science",
  college: "CCIS",
};

describe("admin standing appeals API (US-ACAD-001)", () => {
  it("AC-ACAD-001.12: lists what the API returns for the caller's scope", async () => {
    const fetch = stubFetch(Response.json([appeal]));
    const [first] = await api.list("token");
    expect(first).toMatchObject({ studentName: "Juan Dela Cruz", remarks: null });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      "/api/v1/admin/standing-appeals",
    );
  });

  it("sends the Dean's decision and remarks with PATCH", async () => {
    const fetch = stubFetch(Response.json({ ...appeal, state: "GRANTED", remarks: "Verified." }));
    const decided = await api.decide("token", APPEAL_ID, {
      decision: "GRANT",
      remarks: "Verified.",
    });
    expect(decided.state).toBe("GRANTED");
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).pathname).toBe(`/api/v1/admin/standing-appeals/${APPEAL_ID}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ decision: "GRANT", remarks: "Verified." });
  });

  it("AC-ACAD-001.12: surfaces 404 RESOURCE_NOT_FOUND for an out-of-scope appeal", async () => {
    stubFetch(
      Response.json(
        { status: 404, message: "Not found", detail: "Missing", code: "RESOURCE_NOT_FOUND" },
        { status: 404 },
      ),
    );
    await expect(
      api.decide("token", APPEAL_ID, { decision: "DENY", remarks: "No." }),
    ).rejects.toMatchObject({ status: 404, code: "RESOURCE_NOT_FOUND" });
  });
});
