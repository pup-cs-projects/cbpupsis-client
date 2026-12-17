import type { Session } from "@cbpupsis/shared/auth";
import {
  createAdminShiftRequestsApi,
  type AdminShiftRequestsApi,
  type ShiftRequestDecisionInput,
} from "@cbpupsis/shared/forms/shift-requests";
import { apiClient, session } from "../../lib/auth";

export function createShiftRequestsDataSource(
  api: AdminShiftRequestsApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    list: (signal?: AbortSignal) => auth.authorized((token) => api.list(token, signal)),
    decide: (requestId: string, input: ShiftRequestDecisionInput) =>
      auth.authorized((token) => api.decide(token, requestId, input)),
  };
}

export type ShiftRequestsDataSource = ReturnType<typeof createShiftRequestsDataSource>;

export const shiftRequestsDataSource = createShiftRequestsDataSource(
  createAdminShiftRequestsApi(apiClient),
  session,
);
