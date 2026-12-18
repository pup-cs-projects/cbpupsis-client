import type { Session } from "@cbpupsis/shared/auth";
import {
  createAdminRecordsRequestsApi,
  type AdminRecordsRequestsApi,
  type RecordsDecisionInput,
} from "@cbpupsis/shared/forms/records-requests";
import { apiClient, session } from "../../lib/auth";

export function createRecordsRequestsDataSource(
  api: AdminRecordsRequestsApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    list: (signal?: AbortSignal) => auth.authorized((token) => api.list(token, signal)),
    decide: (requestId: string, input: RecordsDecisionInput) =>
      auth.authorized((token) => api.decide(token, requestId, input)),
  };
}

export type RecordsRequestsDataSource = ReturnType<typeof createRecordsRequestsDataSource>;

export const recordsRequestsDataSource = createRecordsRequestsDataSource(
  createAdminRecordsRequestsApi(apiClient),
  session,
);
