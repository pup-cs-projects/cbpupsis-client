import type { AdminPosition } from "@cbpupsis/shared/auth";

/**
 * Who may open "Grade appeals" and who may decide. `/admin/me` returns the position, not the
 * permission list, so this mirrors the API's seed (scripts/seed_iam.py): ReadGradeAppeal goes to
 * Chair, Dean, and Registrar; DecideEscalatedGradeAppeal to the Department Chair alone. Hiding
 * the link and buttons is UX only: the API scopes the list and answers anyone else with 403. The
 * page never filters rows by role.
 */
export const GRADE_APPEAL_READERS = ["chairperson", "dean", "registrar"] as const;

export function canReadGradeAppeals(position: AdminPosition | string | undefined): boolean {
  return (GRADE_APPEAL_READERS as readonly string[]).includes(position ?? "");
}

export function canDecideGradeAppeals(position: AdminPosition | string | undefined): boolean {
  return position === "chairperson";
}

/** Whose escalated appeals the API returns for this position. */
export function gradeAppealScopeLabel(position: string | undefined): string {
  if (position === "chairperson")
    return "Escalated appeals on your department's courses. Approve or reject the ones pending your decision.";
  if (position === "dean")
    return "Escalated appeals on your college's courses. You can read them only.";
  return "Escalated appeals from every college. You can read them only.";
}
