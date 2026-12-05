import type { ApiClient } from "../api/client";
import { parseStandingAppeal, parseStandingAppeals, type StandingAppeal } from "./common";

export type StandingDecision = "GRANT" | "DENY";

export interface StandingAppealDecision {
  decision: StandingDecision;
  /** Required for both decisions; the API answers 422 DECISION_REMARKS_REQUIRED without it. */
  remarks: string;
}

/**
 * The admin "Standing appeals" page (US-ACAD-001). The API scopes the list to the caller (Chair:
 * department, Dean: college, Registrar: all) and answers an out-of-scope id with 404
 * RESOURCE_NOT_FOUND (AC-ACAD-001.12). Only the College Dean may decide.
 */
export function createAdminStandingAppealsApi(client: ApiClient) {
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<StandingAppeal[]> {
      return parseStandingAppeals(
        await client.request("/admin/standing-appeals", { method: "GET", accessToken, signal }),
      );
    },

    /** 409 REQUEST_ALREADY_DECIDED once decided, 422 DECISION_REMARKS_REQUIRED without remarks. */
    async decide(
      accessToken: string,
      appealId: string,
      input: StandingAppealDecision,
    ): Promise<StandingAppeal> {
      return parseStandingAppeal(
        await client.request(`/admin/standing-appeals/${encodeURIComponent(appealId)}`, {
          method: "PATCH",
          accessToken,
          body: { decision: input.decision, remarks: input.remarks },
        }),
      );
    },
  };
}

export type AdminStandingAppealsApi = ReturnType<typeof createAdminStandingAppealsApi>;
