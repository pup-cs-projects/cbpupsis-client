import type { AccountConfig } from "@cbpupsis/account";
import { createApiClient } from "@cbpupsis/shared/api";
import {
  createPasswordApi,
  createSession,
  createSuperadminAuthApi,
  keepSessionAlive,
} from "@cbpupsis/shared/auth";

export const apiClient = createApiClient(
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/v1",
);

export const authApi = createSuperadminAuthApi(apiClient);

/** Password reset and change: the same /auth endpoints for every role. */
export const passwordApi = createPasswordApi(apiClient);

/** This app's one session. Tokens stay in memory; a reload restores it from the refresh cookie. */
export const session = createSession(authApi);

/** What the shared account flows need from this portal. */
export const account: AccountConfig = {
  portalName: "Superadmin Portal",
  session,
  passwordApi,
  keepAlive: () => keepSessionAlive(session, authApi),
};
