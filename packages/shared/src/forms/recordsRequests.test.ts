import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import {
  createAdminRecordsRequestsApi,
  createStudentRecordsRequestsApi,
  holdLabel,
  holdsFromDetails,
} from "./recordsRequests";

const client = createApiClient("http://api.test/api/v1");
const student = createStudentRecordsRequestsApi(client);
const admin = createAdminRecordsRequestsApi(client);
const REQUEST_ID = "70000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** A RecordsRequestRead as the API serializes it (camelCase). */
const row = {
  requestId: REQUEST_ID,
  studentId: "6f1c1e8e-0000-4000-8000-000000000001",
  type: "TRANSCRIPT",
  purpose: "Graduate school application",
  state: "PENDING_CLEARANCE",
  remarks: null,
  verificationCode: null,
  issuedAt: null,
  decidedAt: null,
  createdAt: "2026-12-01T02:00:00Z",
};
const adminRow = {
  ...row,
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  programCode: "BSCS",
  department: "Computer Science",
  college: "CCIS",
  decidedBy: null,
};

describe("student records requests API (US-FORM-005)", () => {
  it("AC-FORM-005.1: files the type and purpose and reads Pending clearance back", async () => {
    const fetch = stubFetch(Response.json(row, { status: 201 }));
    const filed = await student.file("token", {
      type: "TRANSCRIPT",
      purpose: "Graduate school application",
    });
    expect(filed).toMatchObject({ requestId: REQUEST_ID, state: "PENDING_CLEARANCE" });
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).pathname).toBe("/api/v1/student/records-requests");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      type: "TRANSCRIPT",
      purpose: "Graduate school application",
    });
  });

  it("lists the student's own requests", async () => {
    const fetch = stubFetch(Response.json([{ ...row, state: "ISSUED", verificationCode: "abc" }]));
    const [first] = await student.list("token");
    expect(first).toMatchObject({ state: "ISSUED", verificationCode: "abc" });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      "/api/v1/student/records-requests",
    );
  });

  it("AC-FORM-005.3: downloads the issued PDF from the owner's document route", async () => {
    const fetch = stubFetch(
      new Response("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } }),
    );
    const blob = await student.document("token", REQUEST_ID);
    expect(await blob.text()).toBe("%PDF-1.4");
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      `/api/v1/student/records-requests/${REQUEST_ID}/document`,
    );
  });
});

describe("admin records requests API (US-FORM-005)", () => {
  it("AC-FORM-005.7: lists what the API returns for the caller's scope", async () => {
    const fetch = stubFetch(Response.json([adminRow]));
    const [first] = await admin.list("token");
    expect(first).toMatchObject({ studentName: "Juan Dela Cruz", programCode: "BSCS" });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      "/api/v1/admin/records-requests",
    );
  });

  it("AC-FORM-005.3: sends ISSUE with PATCH and no empty remarks", async () => {
    const fetch = stubFetch(Response.json({ ...adminRow, state: "ISSUED" }));
    const decided = await admin.decide("token", REQUEST_ID, { decision: "ISSUE" });
    expect(decided.state).toBe("ISSUED");
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).pathname).toBe(`/api/v1/admin/records-requests/${REQUEST_ID}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ decision: "ISSUE" });
  });

  it("AC-FORM-005.5: sends a rejection with its remarks", async () => {
    const fetch = stubFetch(Response.json({ ...adminRow, state: "REJECTED", remarks: "Wrong." }));
    await admin.decide("token", REQUEST_ID, { decision: "REJECT", remarks: "Wrong." });
    const init = fetch.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ decision: "REJECT", remarks: "Wrong." });
  });

  it("AC-FORM-005.2: surfaces 409 RECORDS_CLEARANCE_INCOMPLETE with its holds", async () => {
    stubFetch(
      Response.json(
        {
          status: 409,
          message: "Conflict",
          detail: "Cannot issue document while student has open clearance holds.",
          code: "RECORDS_CLEARANCE_INCOMPLETE",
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
    const error = await admin.decide("token", REQUEST_ID, { decision: "ISSUE" }).then(
      () => null,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(ApiError);
    const holds = holdsFromDetails((error as ApiError).details);
    expect(holds.map(holdLabel)).toEqual(["Cashier: Unpaid tuition (PHP 1,500.00 outstanding)"]);
  });

  it("rejects a response with an unknown type as INVALID_RESPONSE", async () => {
    stubFetch(Response.json([{ ...adminRow, type: "DIPLOMA" }]));
    await expect(admin.list("token")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
