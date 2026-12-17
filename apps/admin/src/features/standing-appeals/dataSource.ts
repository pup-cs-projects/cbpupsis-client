import type { Session } from "@cbpupsis/shared/auth";
import {
  createAdminStandingAppealsApi,
  type AdminStandingAppealsApi,
  type StandingAppealDecision,
} from "@cbpupsis/shared/standing";
import { apiClient, session } from "../../lib/auth";

export function createStandingAppealsDataSource(
  api: AdminStandingAppealsApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    list: (signal?: AbortSignal) => auth.authorized((token) => api.list(token, signal)),
    decide: (appealId: string, input: StandingAppealDecision) =>
      auth.authorized((token) => api.decide(token, appealId, input)),
  };
}

export type StandingAppealsDataSource = ReturnType<typeof createStandingAppealsDataSource>;

export const standingAppealsDataSource = createStandingAppealsDataSource(
  createAdminStandingAppealsApi(apiClient),
  session,
);
