import type { Session } from "@cbpupsis/shared/auth";
import { createSuperadminBackupsApi, type SuperadminBackupsApi } from "@cbpupsis/shared/backups";

import { apiClient, session } from "../../lib/auth";

/** The backup calls with this portal's session token, so the page never handles tokens. */
export function createBackupsDataSource(
  api: SuperadminBackupsApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    list: (signal?: AbortSignal) => auth.authorized((token) => api.list(token, signal)),
    requestRestore: (backupId: string) =>
      auth.authorized((token) => api.requestRestore(token, backupId)),
    approveRestore: (backupId: string) =>
      auth.authorized((token) => api.approveRestore(token, backupId)),
    restoreStatus: (backupId: string, signal?: AbortSignal) =>
      auth.authorized((token) => api.restoreStatus(token, backupId, signal)),
  };
}

export type BackupsDataSource = ReturnType<typeof createBackupsDataSource>;

export const backupsDataSource = createBackupsDataSource(
  createSuperadminBackupsApi(apiClient),
  session,
);
