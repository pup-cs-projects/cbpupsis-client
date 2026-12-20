import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as parse from "../api/parse";
import type { components } from "../api/schema.gen";
import type { Session, Tokens } from "./session";

export type Schemas = components["schemas"];

export type Role = "student" | "faculty" | "admin" | "superadmin";

export type MfaMethod = "totp" | "webauthn";

/** The password step's result for every role that requires MFA. Grants no API access. */
export interface MfaChallenge {
  challengeToken: string;
  /** True on first sign-in: the user must set up an authenticator before verifying. */
  enrollmentRequired: boolean;
  /** The factors already enrolled: empty when `enrollmentRequired`, never empty otherwise. */
  methods: MfaMethod[];
}

/**
 * What a token answer says about the session, beyond the tokens. Each is left out when the API
 * does not send it, which an older one does not.
 */
export function parseSessionFacts(
  body: Record<string, unknown>,
): Pick<Tokens, "passwordChangeRequired" | "idleTimeoutSeconds"> {
  return {
    ...(body.passwordChangeRequired === true ? { passwordChangeRequired: true } : {}),
    ...(body.idleTimeoutSeconds === undefined || body.idleTimeoutSeconds === null
      ? {}
      : { idleTimeoutSeconds: parse.positiveNumber(body.idleTimeoutSeconds) }),
  };
}

export function parseTokens(data: unknown, role: Role): Tokens {
  const body = parse.record(data);
  // The role check is defense in depth: a token pair for another role must never start a
  // session in this app, whatever the API returns.
  parse.literal(body.role, role);
  return {
    accessToken: parse.string(body.access_token),
    refreshToken: parse.string(body.refresh_token),
    ...parseSessionFacts(body),
  };
}

export function parseChallenge(data: unknown, allowed: readonly MfaMethod[]): MfaChallenge {
  const body = parse.record(data);
  if (body.mfa_required !== true) parse.invalid();
  const enrollmentRequired = parse.boolean(body.enrollment_required);
  // `methods` lists the factors already enrolled, so it is empty on a first sign-in. A
  // returning sign-in with no method could never be verified, so that stays a contract error.
  const methods = enrollmentRequired
    ? parse.array(body.methods)
    : parse.nonEmptyArray(body.methods);
  return {
    challengeToken: parse.string(body.challenge_token),
    enrollmentRequired,
    methods: methods.map((method) => parse.oneOf(method, allowed)),
  };
}

/** Refresh and logout look the same for every role; only the path differs. */
export function sessionEndpoints(client: ApiClient, role: Role) {
  const base = `/auth/${role}`;
  return {
    /** Without a token, the browser's HttpOnly refresh cookie carries it (after a reload). */
    async refresh(refreshToken?: string): Promise<Tokens> {
      const body: Schemas["RefreshRequest"] | undefined =
        refreshToken === undefined ? undefined : { refresh_token: refreshToken };
      return parseTokens(await client.request(`${base}/refresh`, { body }), role);
    },
    async logout(refreshToken: string): Promise<void> {
      const body: Schemas["RefreshRequest"] = { refresh_token: refreshToken };
      await client.request(`${base}/logout`, { body });
    },
    /** Restart the API's idle clock and nothing else. The same path serves every role. */
    async keepAlive(accessToken: string): Promise<void> {
      await client.request("/auth/keep-alive", { accessToken });
    },
  };
}

/**
 * "Stay signed in": restart the API's idle clock. An API without the keep-alive route yet
 * answers 404 before it looks at the session, so reading the account does the job there.
 */
export async function keepSessionAlive(
  session: Session,
  api: { keepAlive(accessToken: string): Promise<void>; me(accessToken: string): Promise<unknown> },
): Promise<void> {
  await session.authorized(async (accessToken) => {
    try {
      await api.keepAlive(accessToken);
    } catch (error) {
      if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 405)) {
        throw error;
      }
      await api.me(accessToken);
    }
  });
}
