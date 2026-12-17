import type { AdminPosition } from "@cbpupsis/shared/auth";

/**
 * The positions that may open Evaluation results. `/admin/me` returns the position, not the
 * permission list, so this mirrors the API: ReadAllFacultyEvaluation goes to the Chair (their
 * department) and the Dean (their college) only. Registrar and Finance get 403
 * AUTH_INSUFFICIENT_ROLE. Hiding the nav item is UX only; the API decides, and scopes the data.
 */
export const EVALUATION_RESULT_POSITIONS = ["chairperson", "dean"] as const;

export function canReadEvaluationResults(position: AdminPosition | string | undefined): boolean {
  return (EVALUATION_RESULT_POSITIONS as readonly string[]).includes(position ?? "");
}

/** Whose sections the API returns for this position. */
export function evaluationScopeLabel(position: string | undefined): string {
  if (position === "chairperson") return "Sections in your department";
  if (position === "dean") return "Sections in your college";
  return "Sections in your scope";
}

/** The query key factory for this feature. */
export const evaluationResultKeys = {
  all: ["evaluation-results"] as const,
  page: (owner: string | undefined, offset: number) =>
    [...evaluationResultKeys.all, owner, offset] as const,
};
