import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as parse from "../api/parse";

// Hand-written until src/api/schema.gen.ts is regenerated from an API that serves the role filter
// and the CSV export (US-ADM-002). The shapes follow the API's users schemas as shipped:
// UserListItem, UserRead, and AccountCreate are all snake_case. The CSV export's columns are
// camelCase: name, institutionalId, role, status.

/** The role a listed account carries, and the values the role filter takes. */
export const USER_LIST_ROLES = ["STUDENT", "FACULTY", "ADMIN", "SUPERADMIN"] as const;
export type UserListRole = (typeof USER_LIST_ROLES)[number];

/** The role a new account is given (AccountRole). Admin roles carry their position. */
export const ACCOUNT_ROLES = [
  "student",
  "faculty",
  "admin_registrar",
  "admin_finance",
  "admin_chairperson",
  "admin_dean",
  "admin_advisor",
] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

/** The optional fields each account role must supply (ROLE_REQUIRED_FIELDS). */
export type AccountRoleField =
  "institutionalId" | "birthdate" | "program" | "yearLevel" | "department" | "college";

export const ROLE_REQUIRED_FIELDS: Record<AccountRole, readonly AccountRoleField[]> = {
  student: ["institutionalId", "birthdate", "program", "yearLevel"],
  faculty: ["institutionalId", "department"],
  admin_registrar: [],
  admin_finance: [],
  admin_chairperson: ["department"],
  admin_dean: ["college"],
  admin_advisor: [],
};

/** The list role an account of this role shows under, so a new row can be matched to a filter. */
export function listRoleOf(role: AccountRole): UserListRole {
  if (role === "student") return "STUDENT";
  if (role === "faculty") return "FACULTY";
  return "ADMIN";
}

/** Student numbers and employee ids share one shape (BR-AUTH-001). */
export const INSTITUTIONAL_ID_PATTERN = /^\d{4}-\d{5}-[A-Z]{2}-\d$/;

/** The refusal codes the user endpoints answer with (ERROR-CODES.md). */
export const USER_ERROR = {
  alreadyExists: "USER_ALREADY_EXISTS",
  programUnknown: "ACCOUNT_PROGRAM_UNKNOWN",
  superadminRequired: "SUPERADMIN_ROLE_REQUIRED",
} as const;

/** One account, as `GET /admin/users` lists it (AC-ADM-002.3). */
export interface UserListItem {
  id: string;
  email: string;
  /** The profile's first and last name, else `full_name`; null for an operator-script account. */
  name: string | null;
  institutionalId: string | null;
  role: UserListRole | null;
  isActive: boolean;
}

export interface UserPage {
  items: UserListItem[];
  total: number;
  limit: number;
  offset: number;
}

/** The list's filters. An omitted one returns accounts in either state. */
export interface UserFilters {
  role?: UserListRole;
  isActive?: boolean;
}

/** An account as the create, deactivate, and reactivate calls answer with it. */
export interface UserAccount {
  id: string;
  email: string;
  fullName: string | null;
  isActive: boolean;
}

/** One account to create (AC-ADM-002.1). No password: the API mails a temporary one. */
export interface AccountCreateInput {
  firstName: string;
  surname: string;
  email: string;
  role: AccountRole;
  institutionalId?: string;
  /** YYYY-MM-DD, in the past. */
  birthdate?: string;
  department?: string;
  college?: string;
  /** A program code, such as BSCS. */
  program?: string;
  yearLevel?: number;
}

/** The field a 409 USER_ALREADY_EXISTS names, or null when the API could not tell. */
export function conflictField(error: unknown): "email" | "institutionalId" | null {
  if (!(error instanceof ApiError) || error.code !== USER_ERROR.alreadyExists) return null;
  const field = error.details?.field;
  if (field === "email") return "email";
  if (field === "institutional_id") return "institutionalId";
  return null;
}

function parseListItem(value: unknown): UserListItem {
  const raw = parse.record(value);
  const name = parse.optionalString(raw.name) ?? parse.optionalString(raw.full_name);
  return {
    id: parse.string(raw.id),
    email: parse.string(raw.email),
    name,
    institutionalId: parse.optionalString(raw.institutional_id),
    role:
      raw.role === undefined || raw.role === null ? null : parse.oneOf(raw.role, USER_LIST_ROLES),
    isActive: parse.boolean(raw.is_active),
  };
}

function parsePage(value: unknown): UserPage {
  const raw = parse.record(value);
  return {
    items: parse.array(raw.items).map(parseListItem),
    total: parse.nonNegativeInteger(raw.total),
    limit: parse.nonNegativeInteger(raw.limit),
    offset: parse.nonNegativeInteger(raw.offset),
  };
}

function parseAccount(value: unknown): UserAccount {
  const raw = parse.record(value);
  return {
    id: parse.string(raw.id),
    email: parse.string(raw.email),
    fullName: parse.optionalString(raw.full_name),
    isActive: parse.boolean(raw.is_active),
  };
}

/** The query string for a set of filters, as both the list and the export read it. */
export function filterQuery(filters: UserFilters, page?: { limit: number; offset: number }) {
  const query = new URLSearchParams();
  if (filters.role) query.set("role", filters.role);
  if (filters.isActive !== undefined) query.set("is_active", String(filters.isActive));
  if (page) {
    query.set("limit", String(page.limit));
    query.set("offset", String(page.offset));
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

function createBody(input: AccountCreateInput) {
  const optional = (value: string | undefined) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  };
  return {
    first_name: input.firstName.trim(),
    surname: input.surname.trim(),
    email: input.email.trim(),
    role: input.role,
    institutional_id: optional(input.institutionalId),
    birthdate: optional(input.birthdate),
    department: optional(input.department),
    college: optional(input.college),
    program: optional(input.program),
    year_level: input.yearLevel,
  };
}

/** The Superadmin user management endpoints (US-ADM-002). Any other session gets 403. */
export function createAdminUsersApi(client: ApiClient) {
  const userPath = (userId: string) => `/admin/users/${encodeURIComponent(userId)}`;
  return {
    /** Accounts, newest first. An unknown role is 422 VALIDATION_ERROR (AC-ADM-002.3). */
    async list(
      accessToken: string,
      filters: UserFilters,
      page: { limit: number; offset: number },
      signal?: AbortSignal,
    ): Promise<UserPage> {
      const data = await client.request(`/admin/users${filterQuery(filters, page)}`, {
        method: "GET",
        accessToken,
        signal,
      });
      return parsePage(data);
    },

    /** The CSV of every account the same filters list, unpaged (AC-ADM-002.9). */
    async exportCsv(accessToken: string, filters: UserFilters): Promise<Blob> {
      return client.requestBlob(`/admin/users/export${filterQuery(filters)}`, {
        accessToken,
        timeoutMs: 60_000,
      });
    },

    /** 201 with the account; 409 USER_ALREADY_EXISTS names the field (AC-ADM-002.1, .2). */
    async create(accessToken: string, input: AccountCreateInput): Promise<UserAccount> {
      return parseAccount(
        await client.request("/admin/users", {
          method: "POST",
          accessToken,
          body: createBody(input),
        }),
      );
    },

    /** Ends every session; 422 when aimed at the caller (AC-ADM-002.4, .7). */
    async deactivate(accessToken: string, userId: string): Promise<UserAccount> {
      return parseAccount(
        await client.request(`${userPath(userId)}/deactivate`, { method: "POST", accessToken }),
      );
    },

    /** AC-ADM-002.5. */
    async reactivate(accessToken: string, userId: string): Promise<UserAccount> {
      return parseAccount(
        await client.request(`${userPath(userId)}/reactivate`, { method: "POST", accessToken }),
      );
    },

    /** 204: a new temporary password is mailed and every session ends (AC-ADM-002.6). */
    async reissueTemporaryPassword(accessToken: string, userId: string): Promise<void> {
      await client.request(`${userPath(userId)}/reissue-temporary-password`, {
        method: "POST",
        accessToken,
      });
    },
  };
}

export type AdminUsersApi = ReturnType<typeof createAdminUsersApi>;
