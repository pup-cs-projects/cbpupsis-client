import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { createStudentPetitionsApi, petitionKindLabel, petitionStepLabel } from "./petitions";

const api = createStudentPetitionsApi(createApiClient("http://api.test/api/v1"));

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const item = {
  id: "70000000-0000-4000-8000-000000000001",
  kind: "GRADE_APPEAL",
  subject: "Grade appeal: COMP 016",
  filedAt: "2026-07-01T02:00:00Z",
  status: "PENDING_REVIEW",
  step: "PENDING_CHAIR",
  decidedAt: null,
  remarks: null,
};

describe("student petitions API (US-FORM-003)", () => {
  it("AC-FORM-003.1: lists the page the API returns", async () => {
    const fetch = stubFetch(Response.json({ items: [item], total: 1, limit: 20, offset: 0 }));
    const page = await api.list("token");
    expect(page.items[0]).toMatchObject({ kind: "GRADE_APPEAL", step: "PENDING_CHAIR" });
    expect(new URL(String(fetch.mock.calls[0]![0])).pathname).toBe("/api/v1/student/petitions");
  });

  it("AC-FORM-003.4: sends kind, status, limit, and offset", async () => {
    const fetch = stubFetch(Response.json({ items: [], total: 0, limit: 10, offset: 10 }));
    await api.list("token", { kind: "WAIVER", status: "APPROVED", limit: 10, offset: 10 });
    const url = new URL(String(fetch.mock.calls[0]![0]));
    expect(Object.fromEntries(url.searchParams)).toEqual({
      kind: "WAIVER",
      status: "APPROVED",
      limit: "10",
      offset: "10",
    });
  });

  it("keeps a kind the client does not know yet, with its raw label", async () => {
    stubFetch(
      Response.json({ items: [{ ...item, kind: "SHIFT" }], total: 1, limit: 20, offset: 0 }),
    );
    const page = await api.list("token");
    expect(page.items[0]!.kind).toBe("SHIFT");
    expect(petitionKindLabel("SHIFT")).toBe("SHIFT");
    expect(petitionKindLabel("ADD_DROP")).toBe("Add and drop");
  });

  it("AC-FORM-003.3: names the step in words", () => {
    expect(petitionStepLabel("PENDING_CHAIR")).toBe("Waiting for the Department Chair");
    expect(petitionStepLabel("PENDING_REGISTRAR")).toBe("PENDING_REGISTRAR");
  });
});
