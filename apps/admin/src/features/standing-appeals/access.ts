import type { AdminPosition } from "@cbpupsis/shared/auth";

/**
 * Who may open "Standing appeals" and who may decide. `/admin/me` returns the position, not the
 * permission list, so this mirrors the API's policies (academic_standing/constants.py,
 * iam/constants.py): ReadStandingAppeal goes to Chair, Dean, and Registrar; DecideStandingAppeal
 * to the College Dean alone. Hiding the link and buttons is UX only: the API scopes the list
 * itself and answers anyone else with 403. The page never filters rows by role.
 */
export const STANDING_APPEAL_READERS = ["chairperson", "dean", "registrar"] as const;

export function canReadStandingAppeals(position: AdminPosition | string | undefined): boolean {
  return (STANDING_APPEAL_READERS as readonly string[]).includes(position ?? "");
}

export function canDecideStandingAppeals(position: AdminPosition | string | undefined): boolean {
  return position === "dean";
}

/** Whose appeals the API returns for this position (AC-ACAD-001.12). */
export function standingScopeLabel(position: string | undefined): string {
  if (position === "chairperson") return "Appeals from your department. You can read them only.";
  if (position === "dean")
    return "Appeals from your college. Record the review committee's decision on each one.";
  return "Appeals from every college. You can read them only.";
}

export const standingAppealKeys = {
  all: ["standing-appeals"] as const,
  list: (owner: string | undefined) => [...standingAppealKeys.all, "list", owner] as const,
};
