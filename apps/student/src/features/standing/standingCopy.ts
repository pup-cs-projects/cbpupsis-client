import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import type { AppealState, StudentStanding } from "@cbpupsis/shared/standing";

/** The tiers that block enrollment rather than lower the load (AC-ACAD-001.5, .6). */
const BLOCKED: Record<string, string> = {
  "College Dropping":
    "you cannot enroll in your college next term, but you may still shift to another college",
  "University Dismissal": "you cannot enroll next term",
};

const LIFTS_ON_PASS = "It lifts when you pass every unit in a term.";
const LIFTS_ON_APPEAL = "It lifts only if the Dean grants your appeal.";

function units(count: number) {
  return `${count} ${count === 1 ? "unit" : "units"}`;
}

/**
 * One plain sentence: the tier, what it means for next term, and how it lifts. The unit count is
 * the API's `unitReduction`, never a number written here.
 */
export function standingSentence(standing: StudentStanding): string {
  const tier = standing.standing;
  if (tier === "Good Standing") {
    return standing.deficiencyPercentage === null
      ? "Good Standing: you have no completed term yet, so your load next term is not reduced."
      : "Good Standing: your load next term is not reduced.";
  }
  const blocked = BLOCKED[tier];
  if (blocked) return `${tier}: ${blocked}. ${LIFTS_ON_APPEAL}`;
  if (
    tier === "Warning Level 1" ||
    tier === "Warning Level 2" ||
    tier === "Probation" ||
    standing.unitReduction > 0
  ) {
    const load =
      standing.unitReduction > 0
        ? `your limit next term is ${units(standing.unitReduction)} lower`
        : "your load next term is not reduced";
    return `${tier}: ${load}. ${LIFTS_ON_PASS}`;
  }
  // A tier this page does not know yet: the API's own sentence.
  return `${tier}: ${standing.consequence}`;
}

/** "Reduced by 6 units", or "None". */
export function reductionLabel(standing: StudentStanding): string {
  if (BLOCKED[standing.standing]) return "Enrollment blocked";
  return standing.unitReduction > 0 ? `Reduced by ${units(standing.unitReduction)}` : "None";
}

export const APPEAL_STATE_LABELS: Record<AppealState, string> = {
  PENDING_REVIEW: "Pending review",
  GRANTED: "Granted",
  DENIED: "Denied",
};

/** What to tell the student when filing fails, branching on the API's code (AC-ACAD-001.10). */
export function appealErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "ACAD_APPEAL_NOT_ALLOWED")
      return "Only Warning Level 2, Probation, College Dropping, or University Dismissal can be appealed, so this standing cannot be.";
    if (error.code === "ACAD_APPEAL_ALREADY_OPEN")
      return "You already have an appeal under review for this term. Wait for the Dean's decision before filing another.";
  }
  return errorMessage(error);
}
