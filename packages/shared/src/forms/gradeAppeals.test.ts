import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import {
  createAdminGradeAppealsApi,
  createFacultyGradeAppealsApi,
  createStudentGradeAppealsApi,
  gradeAppealErrorField,
  gradeAppealEvidenceName,
  openGradeAppealId,
} from "./gradeAppeals";

const client = createApiClient("http://api.test/api/v1");
const APPEAL_ID = "50000000-0000-4000-8000-000000000001";

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const appealWire = {
  appealId: APPEAL_ID,
  sectionId: "section-1",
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
const reviewWire = {
  ...appealWire,
  studentId: "student-1",
  studentNumber: "2021-00456-MN-0",
  studentName: "Juan Dela Cruz",
  department: "Computer Science",
  college: "CCIS",
};

describe("grade appeals API (US-FORM-002)", () => {
  it("AC-FORM-002.2: files multipart with sectionId, reason, and file", async () => {
    const fetch = stubFetch(Response.json(appealWire, { status: 201 }));
    const file = new File(["%PDF-1.4"], "proof.pdf", { type: "application/pdf" });
    const filed = await createStudentGradeAppealsApi(client).file("token", {
      sectionId: "section-1",
      reason: "My final project was not counted.",
      file,
    });
    expect(filed.status).toBe("PENDING_FACULTY");
    const [url, init] = fetch.mock.calls[0]!;
    expect(new URL(String(url)).pathname).toBe("/api/v1/student/grade-appeals");
    const body = (init as RequestInit).body as FormData;
    expect(body.get("sectionId")).toBe("section-1");
    expect(body.get("reason")).toBe("My final project was not counted.");
    expect(body.get("file")).toBeInstanceOf(File);
  });

  it("reads one of the student's own appeals", async () => {
    const fetch = stubFetch(Response.json({ ...appealWire, status: "APPROVED" }));
    const appeal = await createStudentGradeAppealsApi(client).get("token", APPEAL_ID);
    expect(appeal.status).toBe("APPROVED");
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      `/api/v1/student/grade-appeals/${APPEAL_ID}`,
    );
  });

  it("AC-FORM-002.4: names the refused field", async () => {
    stubFetch(
      Response.json(
        { code: "UNSUPPORTED_MEDIA_TYPE", detail: "No.", field: "file", maxBytes: 5242880 },
        { status: 415 },
      ),
    );
    const error = await createStudentGradeAppealsApi(client)
      .file("token", { sectionId: "s", reason: "r", file: new File(["x"], "x.txt") })
      .catch((failure: unknown) => failure);
    expect(gradeAppealErrorField(error)).toBe("file");
  });

  it("AC-FORM-002.5: reads the open appeal's id", async () => {
    stubFetch(
      Response.json(
        { code: "GRADE_APPEAL_ALREADY_OPEN", detail: "Open.", appealId: APPEAL_ID },
        { status: 409 },
      ),
    );
    const error = await createStudentGradeAppealsApi(client)
      .file("token", { sectionId: "s", reason: "r", file: new File(["x"], "x.pdf") })
      .catch((failure: unknown) => failure);
    expect(openGradeAppealId(error)).toBe(APPEAL_ID);
  });

  it("AC-FORM-002.6: lists faculty appeals with paging", async () => {
    const fetch = stubFetch(Response.json({ items: [reviewWire], total: 1, limit: 20, offset: 0 }));
    const page = await createFacultyGradeAppealsApi(client).list("token", { limit: 20, offset: 0 });
    expect(page.items[0]).toMatchObject({ studentName: "Juan Dela Cruz", postedMark: "3.00" });
    const url = new URL(String(fetch.mock.calls[0]![0]));
    expect(url.pathname).toBe("/api/v1/faculty/grade-appeals");
    expect(url.searchParams.get("limit")).toBe("20");
  });

  it("AC-FORM-002.8: an approval returns the Correction of Entry notice", async () => {
    const fetch = stubFetch(
      Response.json({ ...reviewWire, status: "APPROVED", notice: "File a Correction of Entry." }),
    );
    const decided = await createFacultyGradeAppealsApi(client).decide("token", APPEAL_ID, {
      decision: "APPROVE",
      remarks: "  ",
    });
    expect(decided.notice).toBe("File a Correction of Entry.");
    const init = fetch.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ decision: "APPROVE" });
  });

  it("AC-FORM-002.9: the admin decision goes to the admin path", async () => {
    const fetch = stubFetch(Response.json({ ...reviewWire, status: "REJECTED", notice: null }));
    await createAdminGradeAppealsApi(client).decide("token", APPEAL_ID, {
      decision: "REJECT",
      remarks: "Grades verified.",
    });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe(
      `/api/v1/admin/grade-appeals/${APPEAL_ID}`,
    );
  });
});

describe("evidence download", () => {
  it.each([
    ["faculty", createFacultyGradeAppealsApi],
    ["admin", createAdminGradeAppealsApi],
  ] as const)("reads the file from the %s route with the bearer token", async (portal, create) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("pdf bytes", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const file = await create(createApiClient("http://api.test/api/v1")).evidence("tok", "a/1");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`http://api.test/api/v1/${portal}/grade-appeals/a%2F1/evidence`);
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok");
    expect(file.size).toBe(9);
  });

  it("names the file as the API does", () => {
    expect(gradeAppealEvidenceName("application/pdf")).toBe("grade-appeal-evidence.pdf");
    expect(gradeAppealEvidenceName("image/jpeg")).toBe("grade-appeal-evidence.jpg");
    expect(gradeAppealEvidenceName("image/png")).toBe("grade-appeal-evidence.png");
  });
});
