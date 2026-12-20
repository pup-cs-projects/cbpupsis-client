import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { createAdminAuthApi } from "./admin";
import { keepSessionAlive, parseChallenge } from "./common";
import { createFacultyAuthApi } from "./faculty";
import { createSession } from "./session";
import { createStudentAuthApi } from "./student";
import { createSuperadminAuthApi } from "./superadmin";
import { parseProvisioningUri } from "./totp";

const client = createApiClient("http://api.test/api/v1");

function respond(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sent(fetchMock: ReturnType<typeof respond>) {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, body: JSON.parse(String(init.body)) as unknown };
}

const pair = (role: string) => ({
  access_token: "a",
  refresh_token: "r",
  token_type: "bearer",
  role,
  expires_in: 900,
});

afterEach(() => vi.unstubAllGlobals());

describe("student auth", () => {
  it("signs in with student number, birthdate, and password in the API's field names (AC-101.1)", async () => {
    const fetchMock = respond(pair("student"));

    const tokens = await createStudentAuthApi(client).login({
      studentNumber: "2021-00123-MN-0",
      birthdate: "2003-04-05",
      password: "secret",
    });

    expect(sent(fetchMock)).toEqual({
      url: "http://api.test/api/v1/auth/student/login",
      body: { student_number: "2021-00123-MN-0", birthdate: "2003-04-05", password: "secret" },
    });
    expect(tokens).toEqual({ accessToken: "a", refreshToken: "r" });
  });

  it("refuses a token pair issued for another role", async () => {
    respond(pair("faculty"));

    await expect(
      createStudentAuthApi(client).login({ studentNumber: "x", birthdate: "x", password: "x" }),
    ).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("refreshes from the HttpOnly cookie with no body when no token is in hand", async () => {
    const fetchMock = respond(pair("student"));

    await expect(createStudentAuthApi(client).refresh()).resolves.toEqual({
      accessToken: "a",
      refreshToken: "r",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/auth/student/refresh");
    expect(init.body).toBeUndefined();
    expect(init.credentials).toBe("include");
  });
});

describe("faculty auth", () => {
  it("accepts a development token response but rejects tokens for another role", async () => {
    respond(pair("faculty"));
    const api = createFacultyAuthApi(client);
    const credentials = { employeeId: "2021-00456-MN-0", password: "p" };
    await expect(api.login(credentials)).resolves.toEqual({ accessToken: "a", refreshToken: "r" });
    respond(pair("admin"));
    await expect(api.login(credentials)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
    respond({ access_token: "a", role: "faculty" });
    await expect(api.login(credentials)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("gets only a challenge from the password step, never tokens (AC-102.1)", async () => {
    respond({
      mfa_required: true,
      challenge_token: "c",
      enrollment_required: false,
      methods: ["totp"],
    });

    await expect(
      createFacultyAuthApi(client).login({ employeeId: "2021-00456-MN-0", password: "p" }),
    ).resolves.toEqual({ challengeToken: "c", enrollmentRequired: false, methods: ["totp"] });
  });

  it("returns the session and the recovery codes when enrollment is confirmed (AC-102.2)", async () => {
    respond({ ...pair("faculty"), recovery_codes: ["one", "two"] });

    const result = await createFacultyAuthApi(client).confirmTotp("c", "123456");

    expect(result).toEqual({
      tokens: { accessToken: "a", refreshToken: "r" },
      recoveryCodes: ["one", "two"],
    });
  });

  it("verifies with a recovery code in place of an app code", async () => {
    const fetchMock = respond(pair("faculty"));

    await createFacultyAuthApi(client).verify("c", { recoveryCode: "ABCD-EFGH" });

    expect(sent(fetchMock).body).toEqual({ challenge_token: "c", recovery_code: "ABCD-EFGH" });
  });
});

describe("admin auth", () => {
  it("accepts a development token response but rejects tokens for another role", async () => {
    respond(pair("admin"));
    const api = createAdminAuthApi(client);
    const credentials = { email: "a@pup.edu.ph", password: "p" };
    await expect(api.login(credentials)).resolves.toEqual({ accessToken: "a", refreshToken: "r" });
    respond(pair("superadmin"));
    await expect(api.login(credentials)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
    respond({ access_token: "a", role: "admin" });
    await expect(api.login(credentials)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("carries the security-key challenge with the password step's result (AC-103.1)", async () => {
    respond({
      mfa_required: true,
      challenge_token: "c",
      enrollment_required: false,
      methods: ["totp", "webauthn"],
      webauthn_challenge: "w",
      webauthn_rp_id: "admin.cbpupsis",
      webauthn_credential_id: "cred",
    });

    const challenge = await createAdminAuthApi(client).login({
      email: "a@pup.edu.ph",
      password: "p",
    });

    expect("webauthn" in challenge && challenge.webauthn).toEqual({
      challenge: "w",
      rpId: "admin.cbpupsis",
      credentialId: "cred",
    });
  });

  it("reads the admin's position from /admin/me, including finance", async () => {
    const fetchMock = respond({
      role: "admin",
      id: "i",
      email: "a@pup.edu.ph",
      position: "finance",
    });

    const profile = await createAdminAuthApi(client).me("a");

    expect((fetchMock.mock.calls[0] as [string])[0]).toBe("http://api.test/api/v1/admin/me");
    expect(profile.position).toBe("finance");
  });
});

describe("superadmin auth", () => {
  it("verifies with the code only", async () => {
    const fetchMock = respond(pair("superadmin"));

    await createSuperadminAuthApi(client).verify("c", "123456");

    expect(sent(fetchMock)).toEqual({
      url: "http://api.test/api/v1/auth/superadmin/mfa/verify",
      body: { challenge_token: "c", code: "123456" },
    });
  });
});

describe("parseChallenge", () => {
  const body = (enrollmentRequired: boolean, methods: unknown) => ({
    mfa_required: true,
    challenge_token: "c",
    enrollment_required: enrollmentRequired,
    methods,
  });

  it("accepts a first sign-in with no enrolled method, as the API sends it", () => {
    expect(parseChallenge(body(true, []), ["totp"])).toEqual({
      challengeToken: "c",
      enrollmentRequired: true,
      methods: [],
    });
  });

  it("refuses a returning sign-in with no method to verify", () => {
    expect(() => parseChallenge(body(false, []), ["totp"])).toThrow(
      expect.objectContaining({ code: "INVALID_RESPONSE" }),
    );
  });

  it("refuses a method this role does not support, enrolling or not", () => {
    expect(() => parseChallenge(body(false, ["webauthn"]), ["totp"])).toThrow(
      expect.objectContaining({ code: "INVALID_RESPONSE" }),
    );
    expect(() => parseChallenge(body(true, ["sms"]), ["totp", "webauthn"])).toThrow(
      expect.objectContaining({ code: "INVALID_RESPONSE" }),
    );
  });

  it("refuses methods that are not a list", () => {
    expect(() => parseChallenge(body(true, undefined), ["totp"])).toThrow(
      expect.objectContaining({ code: "INVALID_RESPONSE" }),
    );
  });
});

describe("parseProvisioningUri", () => {
  it("reads the setup key, issuer, and account from the otpauth URI", () => {
    expect(
      parseProvisioningUri(
        "otpauth://totp/CBPUPSIS:ana%40pup.edu.ph?secret=ABC234&issuer=CBPUPSIS",
      ),
    ).toMatchObject({
      secret: "ABC234",
      issuer: "CBPUPSIS",
      accountName: "ana@pup.edu.ph",
      period: 30,
    });
  });

  it("rejects a URI that is not a TOTP provisioning URI", () => {
    expect(() => parseProvisioningUri("https://example.com/?secret=x")).toThrow(ApiError);
  });
});

describe("session facts on token answers", () => {
  const credentials = { studentNumber: "x", birthdate: "x", password: "x" };

  it("reads the temporary password flag and the idle timeout when the API sends them", async () => {
    respond({ ...pair("student"), passwordChangeRequired: true, idleTimeoutSeconds: 600 });

    await expect(createStudentAuthApi(client).login(credentials)).resolves.toEqual({
      accessToken: "a",
      refreshToken: "r",
      passwordChangeRequired: true,
      idleTimeoutSeconds: 600,
    });
  });

  it("refuses an idle timeout that is not a positive number", async () => {
    respond({ ...pair("student"), idleTimeoutSeconds: 0 });

    await expect(createStudentAuthApi(client).login(credentials)).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});

describe("staying signed in", () => {
  function signedIn() {
    const session = createSession({ refresh: vi.fn(), logout: vi.fn() });
    session.signIn({ accessToken: "a", refreshToken: "r" });
    return session;
  }

  it("calls keep-alive with the session's token and nothing else", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await keepSessionAlive(signedIn(), createFacultyAuthApi(client));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/auth/keep-alive");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer a");
  });

  it("reads the account instead when the API has no keep-alive yet", async () => {
    const api = {
      keepAlive: vi.fn().mockRejectedValue(new ApiError(404, undefined)),
      me: vi.fn().mockResolvedValue({}),
    };

    await keepSessionAlive(signedIn(), api);

    expect(api.me).toHaveBeenCalledWith("a");
  });

  it("ends the session when keep-alive says it idled out", async () => {
    const session = signedIn();
    const api = {
      keepAlive: vi.fn().mockRejectedValue(new ApiError(401, "AUTH_SESSION_EXPIRED")),
      me: vi.fn(),
    };

    await expect(keepSessionAlive(session, api)).rejects.toMatchObject({ status: 401 });
    expect(session.isSignedIn()).toBe(false);
    expect(api.me).not.toHaveBeenCalled();
  });
});
