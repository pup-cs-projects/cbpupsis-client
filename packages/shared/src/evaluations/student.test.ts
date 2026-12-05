import { describe, expect, it, vi } from "vitest";

import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { closedPeriodDates, createStudentEvaluationsApi } from "./student";

function http() {
  return {
    request: vi.fn<ApiClient["request"]>(),
    requestBlob: vi.fn<ApiClient["requestBlob"]>(),
  };
}

const listBody = {
  period: {
    id: "p1",
    academicTermId: "t1",
    opensAt: "2026-11-01T00:00:00Z",
    closesAt: "2026-12-15T15:59:59Z",
    isOpen: true,
  },
  questions: [{ id: "commitment", text: "Commitment" }],
  scale: { min: 1, max: 5 },
  sections: [
    {
      sectionId: "s1",
      sectionName: "BSCS 3-1",
      courseCode: "COMP 016",
      courseTitle: "Web Development",
      instructorName: "AJ San Luis",
      evaluated: false,
    },
  ],
};

describe("student evaluations api (US-FORM-001)", () => {
  it("AC-FORM-001.1: reads the period, questions, and each section with its instructor", async () => {
    const client = http();
    client.request.mockResolvedValue(listBody);
    const result = await createStudentEvaluationsApi(client).list("token");
    expect(client.request).toHaveBeenCalledWith("/student/evaluations", {
      method: "GET",
      accessToken: "token",
      signal: undefined,
    });
    expect(result.period?.isOpen).toBe(true);
    expect(result.sections[0]).toEqual({
      sectionId: "s1",
      sectionName: "BSCS 3-1",
      courseCode: "COMP 016",
      courseTitle: "Web Development",
      instructorName: "AJ San Luis",
      evaluated: false,
    });
  });

  it("AC-FORM-001.1: accepts no period and no sections", async () => {
    const client = http();
    client.request.mockResolvedValue({ ...listBody, period: null, sections: [] });
    const result = await createStudentEvaluationsApi(client).list("token");
    expect(result.period).toBeNull();
    expect(result.sections).toEqual([]);
  });

  it("AC-FORM-001.1: rejects a section without its evaluated mark", async () => {
    const client = http();
    client.request.mockResolvedValue({
      ...listBody,
      sections: [{ sectionId: "s1", sectionName: "BSCS 3-1" }],
    });
    await expect(createStudentEvaluationsApi(client).list("token")).rejects.toHaveProperty(
      "code",
      "INVALID_RESPONSE",
    );
  });

  it("AC-FORM-001.2: posts the ratings and a trimmed comment, and sends null for a blank one", async () => {
    const client = http();
    client.request.mockResolvedValue({ sectionId: "s1", evaluated: true });
    const api = createStudentEvaluationsApi(client);
    await api.submit("token", { sectionId: "s1", ratings: { commitment: 5 }, comment: "  Good " });
    await api.submit("token", { sectionId: "s1", ratings: { commitment: 4 }, comment: "   " });
    expect(client.request.mock.calls.map(([, options]) => options?.body)).toEqual([
      { sectionId: "s1", ratings: { commitment: 5 }, comment: "Good" },
      { sectionId: "s1", ratings: { commitment: 4 }, comment: null },
    ]);
    expect(client.request.mock.calls[0]?.[1]?.method).toBe("POST");
  });

  it("AC-FORM-001.6: reads the period dates from a closed-period refusal", () => {
    const error = new ApiError(403, "EVALUATION_PERIOD_CLOSED", {
      details: { opensAt: "2026-11-01T00:00:00Z", closesAt: null },
    });
    expect(closedPeriodDates(error)).toEqual({ opensAt: "2026-11-01T00:00:00Z", closesAt: null });
    expect(closedPeriodDates(new Error("x"))).toEqual({ opensAt: null, closesAt: null });
  });
});
