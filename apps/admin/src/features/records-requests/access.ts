import type { AdminPosition } from "@cbpupsis/shared/auth";

/**
 * Who may open "Records requests" and who may decide. `/admin/me` returns the position, not the
 * permission list, so this mirrors the API's policies (iam/constants.py): ReadRecordsRequest
 * goes to Chair, Dean, and Registrar; IssueRecords to the Registrar alone. Hiding the link and
 * buttons is UX only: the API scopes the list itself and answers anyone else with 403. The page
 * never filters rows by role.
 */
export const RECORDS_REQUEST_READERS = ["chairperson", "dean", "registrar"] as const;

export function canReadRecordsRequests(position: AdminPosition | string | undefined): boolean {
  return (RECORDS_REQUEST_READERS as readonly string[]).includes(position ?? "");
}

export function canIssueRecords(position: AdminPosition | string | undefined): boolean {
  return position === "registrar";
}

/** Whose requests the API returns for this position (AC-FORM-005.7). */
export function recordsScopeLabel(position: string | undefined): string {
  if (position === "chairperson")
    return "Records requests of students in your department. You can read them only.";
  if (position === "dean")
    return "Records requests of students in your college. You can read them only.";
  return "Records requests from every college. Issue each one once the student is cleared, or reject it with remarks.";
}

export const recordsRequestKeys = {
  all: ["records-requests"] as const,
  list: (owner: string | undefined) => [...recordsRequestKeys.all, "list", owner] as const,
};
