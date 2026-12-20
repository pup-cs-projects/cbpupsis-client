import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "./client";
import { ApiError, errorMessage, fieldErrors, isChallengeRejected, isThrottled } from "./errors";

const client = createApiClient("http://api.test/api/v1/");

function respond(status: number, body?: unknown, headers: Record<string, string> = {}) {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      new Response(body === undefined ? null : JSON.stringify(body), { status, headers }),
    );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error("expected an ApiError");
  return error;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("createApiClient", () => {
  it("keeps the envelope's top-level reason, which a payment gateway refusal carries", async () => {
    respond(502, {
      code: "PAYMENT_GATEWAY_ERROR",
      detail: "Rejected.",
      reason: " Insufficient Funds ",
    });

    const error = await rejection(client.request("/student/payments"));

    expect(error.status).toBe(502);
    expect(error.reason).toBe("Insufficient Funds");
  });

  it("sends extra headers, but never lets them replace the client's own", async () => {
    const fetchMock = respond(200, { ok: true });

    await client.request("/student/payments", {
      accessToken: "abc",
      body: { amount: "1.00" },
      headers: { "Idempotency-Key": "k-1", Authorization: "Bearer other", Accept: "text/plain" },
    });

    const headers = new Headers((fetchMock.mock.calls[0] as [string, RequestInit])[1].headers);
    expect(headers.get("Idempotency-Key")).toBe("k-1");
    expect(headers.get("Authorization")).toBe("Bearer abc");
    expect(headers.get("Accept")).toBe("application/json");
  });

  it("joins the path to the base URL and sends the access token as a bearer token", async () => {
    const fetchMock = respond(200, { ok: true });

    await client.request("/auth/student/me", { method: "GET", accessToken: "abc" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/auth/student/me");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer abc");
  });

  it("rejects with the caller's abort reason instead of a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError")));
    const controller = new AbortController();
    const reason = new Error("left the page");
    controller.abort(reason);

    await expect(client.request("/items", { signal: controller.signal })).rejects.toBe(reason);
  });

  it("returns undefined for 204 No Content", async () => {
    respond(204);

    await expect(client.request("/auth/student/logout")).resolves.toBeUndefined();
  });

  it("branches on the envelope's code and keeps the request id for bug reports", async () => {
    respond(401, { detail: "Sign-in failed", request_id: "req-1", code: "AUTH_FAILED" });

    const error = await rejection(client.request("/auth/student/login"));

    expect(error).toMatchObject({ status: 401, code: "AUTH_FAILED", requestId: "req-1" });
  });

  it("AC-FAC-003.2/.3: preserves the published mode-mismatch metadata alongside student row errors", async () => {
    respond(422, {
      code: "GRADE_MODE_MISMATCH",
      detail: "Submitted mark does not fit the section's PASS_FAIL grading mode.",
      gradingMode: "PASS_FAIL",
      allowedMarks: ["PASS", "FAIL"],
      details: { rows: [{ studentId: "student-1", message: "Use Pass or Fail." }] },
    });
    const error = await rejection(client.request("/faculty/sections/section-1/grades/draft"));
    expect(error).toMatchObject({
      code: "GRADE_MODE_MISMATCH",
      details: {
        gradingMode: "PASS_FAIL",
        allowedMarks: ["PASS", "FAIL"],
        rows: [{ studentId: "student-1", message: "Use Pass or Fail." }],
      },
    });
  });

  it("AC-FORM-001.6: keeps a closed evaluation period's dates from the top of the envelope", async () => {
    respond(403, {
      code: "EVALUATION_PERIOD_CLOSED",
      message: "The faculty evaluation period is closed.",
      opensAt: "2026-11-01T00:00:00Z",
      closesAt: null,
    });
    const error = await rejection(client.request("/student/evaluations"));
    expect(error).toMatchObject({
      status: 403,
      code: "EVALUATION_PERIOD_CLOSED",
      details: { opensAt: "2026-11-01T00:00:00Z", closesAt: null },
    });
  });

  it("keeps the field a refusal names at the top of the envelope", async () => {
    respond(409, { code: "USER_ALREADY_EXISTS", detail: "Taken.", field: "institutional_id" });

    const error = await rejection(client.request("/admin/users"));

    expect(error.details).toMatchObject({ field: "institutional_id" });
  });

  it("AC-FORM-002.4: keeps a refused upload's field, formats, and size limit", async () => {
    respond(413, {
      code: "FILE_TOO_LARGE",
      detail: "The file must be at most 5 MB.",
      field: "file",
      acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
      maxBytes: 5242880,
    });
    const error = await rejection(client.request("/student/grade-appeals"));
    expect(error).toMatchObject({
      status: 413,
      details: {
        field: "file",
        acceptedFormats: ["application/pdf", "image/jpeg", "image/png"],
        maxBytes: 5242880,
      },
    });
  });

  it("AC-FORM-002.5: keeps the open appeal's id from a 409", async () => {
    respond(409, { code: "GRADE_APPEAL_ALREADY_OPEN", detail: "Open.", appealId: "appeal-1" });
    const error = await rejection(client.request("/student/grade-appeals"));
    expect(error).toMatchObject({ details: { appealId: "appeal-1" } });
  });

  it("reads a lockout's wait from the body (AC-101.4)", async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    respond(423, { detail: "Locked", code: "AUTH_ACCOUNT_LOCKED", retry_after_seconds: 90 });

    const error = await rejection(client.request("/auth/student/login"));

    expect(error.retryAt).toBe(1_000_000 + 90_000);
    expect(isThrottled(error)).toBe(true);
  });

  it("reads a rate limit's wait from Retry-After when the body has none", async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    respond(429, { detail: "Too many", code: "rate_limited" }, { "Retry-After": "30" });

    const error = await rejection(client.request("/auth/student/login"));

    expect(error.retryAt).toBe(1_000_000 + 30_000);
  });

  it("reports a request that never reached the API as a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    const error = await rejection(client.request("/auth/student/login"));

    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("reports an unreadable success body as an invalid response, not as data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })));

    const error = await rejection(client.request("/auth/student/login"));

    expect(error.code).toBe("INVALID_RESPONSE");
  });
});

describe("the API's own words", () => {
  it("reads detail from the envelope when it is a sentence", async () => {
    respond(401, {
      status: "error",
      message: "Invalid employee ID or password.",
      detail: "Invalid employee ID or password.",
      request_id: "req-2",
      code: "AUTH_FAILED",
    });

    const error = await rejection(client.request("/auth/faculty/login"));

    expect(error.detail).toBe("Invalid employee ID or password.");
    expect(errorMessage(error)).toBe("Invalid employee ID or password.");
  });

  it("falls back to message when detail is missing or blank", async () => {
    respond(400, { message: "Enter a valid email address.", detail: "  ", request_id: "r" });

    const error = await rejection(client.request("/auth/forgot-password"));

    expect(errorMessage(error)).toBe("Enter a valid email address.");
  });

  it("finds no sentence in FastAPI's list of field errors, and says something generic", async () => {
    respond(422, {
      detail: [{ loc: ["body", "email"], msg: "field required", type: "missing" }],
      request_id: "req-422",
    });

    const error = await rejection(client.request("/auth/forgot-password"));

    expect(error.detail).toBeUndefined();
    expect(error.requestId).toBe("req-422");
    expect(errorMessage(error)).toBe("Something went wrong. Try again in a moment.");
  });

  it("has no API text for an error with no body, so it says something generic", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 502 })));

    const error = await rejection(client.request("/auth/student/login"));

    expect(error).toMatchObject({ status: 502, detail: undefined });
    expect(errorMessage(error)).toBe("Something went wrong. Try again in a moment.");
  });

  it("writes its own sentence only when the API never answered", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    const error = await rejection(client.request("/auth/student/login"));

    expect(error.detail).toBeUndefined();
    expect(errorMessage(error)).toBe(
      "We could not reach the server. Check your connection, then try again.",
    );
  });

  it("shows the API's wording unchanged, whatever its code", () => {
    expect(errorMessage(new ApiError(500, undefined, { detail: "Internal server error" }))).toBe(
      "Internal server error",
    );
    expect(errorMessage(new ApiError(401, "SOMETHING_NEW", { detail: "New wording." }))).toBe(
      "New wording.",
    );
  });

  it("treats a bare 401 as a rejected challenge, distinct from a wrong code", () => {
    expect(isChallengeRejected(new ApiError(401, undefined))).toBe(true);
    expect(isChallengeRejected(new ApiError(401, "AUTH_MFA_INVALID"))).toBe(false);
  });

  it("falls back to a generic sentence for a wordless code or a non-API error", () => {
    expect(errorMessage(new ApiError(500, "SOMETHING_NEW"))).toMatch(/Try again/);
    expect(errorMessage(new Error("boom"))).toMatch(/Try again/);
  });
});

describe("a typed route's 422", () => {
  it("gives each refused field its reason, the first one winning", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            detail: [
              { loc: ["body", "phone"], msg: "Value error, Enter a mobile number.", type: "x" },
              { loc: ["body", "phone"], msg: "Second reason.", type: "x" },
              { loc: ["body"], msg: 5 },
            ],
          }),
          { status: 422 },
        ),
      ),
    );

    const error = await createApiClient("http://api.test/api/v1")
      .request("/student/profile", { method: "PATCH", body: {} })
      .catch((caught: unknown) => caught);

    expect(fieldErrors(error)).toEqual({ phone: "Enter a mobile number." });
  });
});
