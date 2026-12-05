import {
  createAdminEvaluationResultsApi,
  type AdminEvaluationResultsApi,
  type EvaluationResultFilters,
} from "@cbpupsis/shared/evaluations/results";
import type { Session } from "@cbpupsis/shared/auth";
import { apiClient, session } from "../../lib/auth";

export function createEvaluationResultsDataSource(
  api: AdminEvaluationResultsApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    list: (filters: EvaluationResultFilters, signal?: AbortSignal) =>
      auth.authorized((token) => api.list(token, filters, signal)),
  };
}

export type EvaluationResultsDataSource = ReturnType<typeof createEvaluationResultsDataSource>;

export const evaluationResultsDataSource = createEvaluationResultsDataSource(
  createAdminEvaluationResultsApi(apiClient),
  session,
);
