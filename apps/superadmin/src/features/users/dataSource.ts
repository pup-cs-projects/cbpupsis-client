import type { Session } from "@cbpupsis/shared/auth";
import {
  createAdminUsersApi,
  type AccountCreateInput,
  type AdminUsersApi,
  type UserFilters,
} from "@cbpupsis/shared/users";

import { apiClient, session } from "../../lib/auth";

/** The user management calls with this portal's session token, so the page never handles tokens. */
export function createUsersDataSource(api: AdminUsersApi, auth: Pick<Session, "authorized">) {
  return {
    list: (filters: UserFilters, page: { limit: number; offset: number }, signal?: AbortSignal) =>
      auth.authorized((token) => api.list(token, filters, page, signal)),
    exportCsv: (filters: UserFilters) => auth.authorized((token) => api.exportCsv(token, filters)),
    create: (input: AccountCreateInput) => auth.authorized((token) => api.create(token, input)),
    deactivate: (userId: string) => auth.authorized((token) => api.deactivate(token, userId)),
    reactivate: (userId: string) => auth.authorized((token) => api.reactivate(token, userId)),
    reissueTemporaryPassword: (userId: string) =>
      auth.authorized((token) => api.reissueTemporaryPassword(token, userId)),
  };
}

export type UsersDataSource = ReturnType<typeof createUsersDataSource>;

export const usersDataSource = createUsersDataSource(createAdminUsersApi(apiClient), session);
