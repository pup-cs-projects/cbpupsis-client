import type { Session } from "@cbpupsis/shared/auth";
import {
  createSuperadminMonitoringApi,
  type ErrorFilters,
  type SuperadminMonitoringApi,
} from "@cbpupsis/shared/monitoring";

import { apiClient, session } from "../../lib/auth";

/** The monitoring calls with this portal's session token, so the page never handles tokens. */
export function createMonitoringDataSource(
  api: SuperadminMonitoringApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    summary: (signal?: AbortSignal) => auth.authorized((token) => api.summary(token, signal)),
    errors: (
      filters: ErrorFilters,
      page: { limit: number; offset: number },
      signal?: AbortSignal,
    ) => auth.authorized((token) => api.errors(token, filters, page, signal)),
    alerts: (signal?: AbortSignal) => auth.authorized((token) => api.alerts(token, signal)),
  };
}

export type MonitoringDataSource = ReturnType<typeof createMonitoringDataSource>;

export const monitoringDataSource = createMonitoringDataSource(
  createSuperadminMonitoringApi(apiClient),
  session,
);
