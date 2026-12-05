import { describe, expect, it, vi } from "vitest";

import type { ApiClient } from "../api/client";
import {
  createAdminEvaluationResultsApi,
  createFacultyEvaluationResultsApi,
  evaluationResultsQuery,
} from "./results";

function http() {
  return {
    request: vi.fn<ApiClient["request"]>(),
    requestBlob: vi.fn<ApiClient["requestBlob"]>(),
  };
}

const result = {
  sectionId: "s/1",
  sectionName: "BSCS 3-1",
  academicTermId: "t1",
  courseCode: "COMP 016",
  courseTitle: "Web Development",
  instructorName: "AJ San Luis",
  responseCount: 6,
  minimumResponses: 5,
  insufficientResponses: false,
  questions: [
    {
      questionId: "commitment",
      text: "Commitment",
      counts: { "1": 0, "2": 0, "3": 1, "4": 2, "5": 3 },
      average: 4.33,
    },
  ],
  comments: ["Clear lessons."],
};

describe("evaluation results api (US-FORM-001)", () => {
  it("AC-FORM-001.5: reads one section's totals and comments on the faculty route", async () => {
    const client = http();
    client.request.mockResolvedValue(result);
    const parsed = await createFacultyEvaluationResultsApi(client).section("token", "s/1");
    expect(client.request.mock.calls[0]?.[0]).toBe(
      "/faculty/sections/s%2F1/evaluation-results",
    );
    expect(parsed.questions[0]?.counts).toEqual({ "1": 0, "2": 0, "3": 1, "4": 2, "5": 3 });
    expect(parsed.comments).toEqual(["Clear lessons."]);
  });

  it("AC-FORM-001.5: keeps no field the contract does not name", async () => {
    const client = http();
    client.request.mockResolvedValue({ ...result, studentId: "leak" });
    const parsed = await createFacultyEvaluationResultsApi(client).section("token", "s1");
    expect(parsed).not.toHaveProperty("studentId");
  });

  it("AC-FORM-001.8: drops ratings and comments when there are too few responses", async () => {
    const client = http();
    client.request.mockResolvedValue({
      ...result,
      responseCount: 2,
      insufficientResponses: true,
      questions: [],
      comments: [],
    });
    const parsed = await createFacultyEvaluationResultsApi(client).section("token", "s1");
    expect(parsed.insufficientResponses).toBe(true);
    expect(parsed.questions).toEqual([]);
    expect(parsed.comments).toEqual([]);
  });

  it("AC-FORM-001.5: pages the admin results and sends only the filters given", async () => {
    const client = http();
    client.request.mockResolvedValue({ items: [result], total: 1, limit: 20, offset: 0 });
    const page = await createAdminEvaluationResultsApi(client).list("token", {
      termId: " t1 ",
      limit: 20,
      offset: 0,
    });
    expect(client.request.mock.calls[0]?.[0]).toBe(
      "/admin/evaluation-results?termId=t1&limit=20&offset=0",
    );
    expect(page.total).toBe(1);
    expect(evaluationResultsQuery({})).toBe("");
  });
});
