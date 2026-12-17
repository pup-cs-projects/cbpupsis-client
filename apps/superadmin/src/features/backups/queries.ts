import type { Backup, BackupList, RestoreState } from "@cbpupsis/shared/backups";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { BackupsDataSource } from "./dataSource";

/** How often a restore that is under way is read again (AC-ADM-001.6). */
export const RESTORE_POLL_MS = 10_000;

export const backupKeys = {
  all: ["backups"] as const,
  list: () => [...backupKeys.all, "list"] as const,
  restore: (backupId: string) => [...backupKeys.all, "restore", backupId] as const,
};

export function useBackups(dataSource: BackupsDataSource) {
  return useQuery({
    queryKey: backupKeys.list(),
    queryFn: ({ signal }) => dataSource.list(signal),
    retry: false,
  });
}

/** True while the restore moves on by itself: approved, then running, until it ends. */
function isUnderWay(state: RestoreState | null | undefined): boolean {
  return state?.status === "approved" || state?.status === "running";
}

/**
 * A backup's restore request, read from its own GET (not from the request or approve answers).
 * While it is approved or running it is read every 10 seconds, and stops once it succeeded or
 * failed.
 */
export function useRestoreState(dataSource: BackupsDataSource, backupId: string, enabled: boolean) {
  return useQuery({
    queryKey: backupKeys.restore(backupId),
    queryFn: ({ signal }) => dataSource.restoreStatus(backupId, signal),
    enabled,
    retry: false,
    refetchInterval: (query) => (isUnderWay(query.state.data) ? RESTORE_POLL_MS : false),
    // Keep following a running restore while the tab is in the background, so the result is
    // already current when the superadmin comes back.
    refetchIntervalInBackground: true,
  });
}

export function useRequestRestore(dataSource: BackupsDataSource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (backupId: string) => dataSource.requestRestore(backupId),
    retry: false,
    onSuccess: async (_receipt, backupId) => {
      // 202 means the request is saved as pending (AC-ADM-001.2). Mark the row now, then read
      // the request back from the API for who asked and when.
      queryClient.setQueryData<BackupList>(
        backupKeys.list(),
        (list) =>
          list && {
            ...list,
            items: list.items.map((item): Backup =>
              item.id === backupId ? { ...item, restoreStatus: "pending" } : item,
            ),
          },
      );
      await queryClient.invalidateQueries({ queryKey: backupKeys.restore(backupId) });
    },
  });
}

export function useApproveRestore(dataSource: BackupsDataSource, backupId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => dataSource.approveRestore(backupId),
    retry: false,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: backupKeys.restore(backupId) }),
        queryClient.invalidateQueries({ queryKey: backupKeys.list() }),
      ]);
    },
  });
}
