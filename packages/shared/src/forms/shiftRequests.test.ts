import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import {
  createAdminShiftRequestsApi,
  createStudentShiftRequestsApi,
  holdLabel,
  holdsFromDetails,
  shiftTargetLabel,
} from "./shiftRequests";

const client = createApiClient("http://api.test/api/v1");
const student = createStudentShiftRequestsApi(client);
const admin = createAdminShiftRequestsApi(client);
const REQUEST_ID = "50000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** A ShiftRequestRead as the API serializes it (camelCase). */
const row = {
  id: REQUEST_ID,
  requestId: REQUEST_ID,
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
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
  reason: "Career change.",
  state: "PENDING_RELEASE",
  remarks: null,
  rejectedStep: null,
  version: 1,
  createdAt: "2026-12-01T02:00:00Z",
  updatedAt: "2026-12-01T02:00:00Z",
};

describe("student shift requests API (US-FORM-004)", () => {
  it("AC-FORM-004.1: files with targetProgramCode and reason, and reads the state back", async () => {
    const fetch = stubFetch(Response.json(row, { status: 201 }));
    const filed = await student.file("token", { targetProgramCode: "BSA", reason: "Career." });
    expect(filed).toMatchObject({ requestId: REQUEST_ID, state: "PENDING_RELEASE" });
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).pathname).toBe("/api/v1/student/shift-requests");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      targetProgramCode: "BSA",
      reason: "Career.",
    });
  });

  it("lists the student's own requests", async () => {
    const fetch = stubFetch(Response.json([row]));
    const [first] = await student.list("token");
    expect(first).toMatchObject({ targetProgramCode: "BSA", currentCollege: "CCIS" });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      "/api/v1/student/shift-requests",
    );
  });

  it("lists the programs the student may shift to", async () => {
    const fetch = stubFetch(
      Response.json([
        {
          id: "70000000-0000-4000-8000-000000000001",
          code: "BSA",
          name: "Bachelor of Science in Accountancy",
          department: "Accountancy",
          college: "College of Accountancy and Finance",
        },
        {
          id: "70000000-0000-4000-8000-000000000002",
          code: "BSX",
          name: "Bachelor of Science in Something",
          department: "Something",
          college: null,
        },
      ]),
    );
    const programs = await student.programs("token");
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      "/api/v1/student/shift-requests/programs",
    );
    expect(programs.map(shiftTargetLabel)).toEqual([
      "BSA: Bachelor of Science in Accountancy (College of Accountancy and Finance)",
      "BSX: Bachelor of Science in Something",
    ]);
  });

  it("AC-FORM-004.2: surfaces 409 SHIFT_HOLD_OPEN with its holds", async () => {
    stubFetch(
      Response.json(
        {
          status: 409,
          message: "Conflict",
          detail: "Resolve your open holds.",
          code: "SHIFT_HOLD_OPEN",
          details: {
            holds: [
              {
                type: "FINANCIAL",
                office: "Cashier",
                description: "Unpaid tuition",
                amountOutstanding: "1500.00",
                currency: "PHP",
              },
            ],
          },
        },
        { status: 409 },
      ),
    );
    const error = await student.file("token", { targetProgramCode: "BSA", reason: "x" }).then(
      () => null,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(ApiError);
    const holds = holdsFromDetails((error as ApiError).details);
    expect(holds).toHaveLength(1);
    expect(holdLabel(holds[0]!)).toBe("Cashier: Unpaid tuition (PHP 1,500.00 outstanding)");
  });
});

describe("admin shift requests API (US-FORM-004)", () => {
  it("AC-FORM-004.7: lists what the API returns for the caller's scope", async () => {
    const fetch = stubFetch(Response.json([row]));
    const [first] = await admin.list("token");
    expect(first).toMatchObject({ studentName: "Juan Dela Cruz", targetCollege: "CAF" });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe("/api/v1/admin/shift-requests");
  });

  it("AC-FORM-004.3: sends a release with PATCH and no empty remarks", async () => {
    const fetch = stubFetch(Response.json({ ...row, state: "PENDING_ACCEPTANCE" }));
    const decided = await admin.decide("token", REQUEST_ID, { decision: "RELEASE" });
    expect(decided.state).toBe("PENDING_ACCEPTANCE");
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).pathname).toBe(`/api/v1/admin/shift-requests/${REQUEST_ID}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ decision: "RELEASE" });
  });

  it("AC-FORM-004.3: sends a rejection with its remarks", async () => {
    const fetch = stubFetch(Response.json({ ...row, state: "REJECTED", remarks: "No slots." }));
    await admin.decide("token", REQUEST_ID, { decision: "REJECT", remarks: "No slots." });
    const init = fetch.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ decision: "REJECT", remarks: "No slots." });
  });

  it("rejects a response with an unknown state as INVALID_RESPONSE", async () => {
    stubFetch(Response.json([{ ...row, state: "SOMETHING_ELSE" }]));
    await expect(admin.list("token")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});

describe("holdsFromDetails", () => {
  it("reads nothing from details without holds", () => {
    expect(holdsFromDetails(undefined)).toEqual([]);
    expect(holdsFromDetails({ holds: "nope" })).toEqual([]);
  });

  it("labels a hold with no amount and fills a missing office", () => {
    const [hold] = holdsFromDetails({
      holds: [{ type: "ACADEMIC", description: "Missing grade" }],
    });
    expect(holdLabel(hold!)).toBe("Office not specified: Missing grade");
  });
});
