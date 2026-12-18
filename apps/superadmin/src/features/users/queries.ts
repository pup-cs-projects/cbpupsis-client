import type { AccountCreateInput, UserFilters } from "@cbpupsis/shared/users";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { UsersDataSource } from "./dataSource";

/** Accounts on one page of the list. */
export const PAGE_SIZE = 25;

export const userKeys = {
  all: ["users"] as const,
  list: (filters: UserFilters, offset: number) =>
    [...userKeys.all, "list", filters, offset] as const,
};

export function useUsers(dataSource: UsersDataSource, filters: UserFilters, offset: number) {
  return useQuery({
    queryKey: userKeys.list(filters, offset),
    queryFn: ({ signal }) => dataSource.list(filters, { limit: PAGE_SIZE, offset }, signal),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** The three confirmed row actions (AC-ADM-002.4 to AC-ADM-002.6). */
export type UserAction = "deactivate" | "reactivate" | "reissue";

export function useUserAction(dataSource: UsersDataSource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, userId }: { action: UserAction; userId: string }) => {
      if (action === "deactivate") await dataSource.deactivate(userId);
      else if (action === "reactivate") await dataSource.reactivate(userId);
      else await dataSource.reissueTemporaryPassword(userId);
    },
    retry: false,
    onSuccess: async (_result, { action }) => {
      if (action !== "reissue") await queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useCreateUser(dataSource: UsersDataSource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AccountCreateInput) => dataSource.create(input),
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });
}

export function useExportUsers(dataSource: UsersDataSource) {
  return useMutation({
    mutationFn: (filters: UserFilters) => dataSource.exportCsv(filters),
    retry: false,
  });
}
