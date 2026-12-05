import * as parse from "../api/parse";

/**
 * Academic standing and standing appeals (US-ACAD-001, API #105).
 * Contract: the API's docs/openapi.json (`StandingRead`, `StandingAppealRead`); fields are
 * camelCase. The tiers are the Handbook's six; the API never returns `Suspension`.
 */
export const STANDING_TIERS = [
  "Good Standing",
  "Warning Level 1",
  "Warning Level 2",
  "Probation",
  "College Dropping",
  "University Dismissal",
] as const;
export type StandingTier = (typeof STANDING_TIERS)[number];

export function isStandingTier(value: string): value is StandingTier {
  return (STANDING_TIERS as readonly string[]).includes(value);
}

/**
 * The tiers a student may appeal: the restricting ones. Mirrors the API's
 * APPEALABLE_STANDING_TIERS (academic_standing/constants.py); Good Standing and Warning Level 1
 * answer 409 ACAD_APPEAL_NOT_ALLOWED.
 */
export const APPEALABLE_STANDING_TIERS: readonly StandingTier[] = [
  "Warning Level 2",
  "Probation",
  "College Dropping",
  "University Dismissal",
];

export const APPEAL_STATES = ["PENDING_REVIEW", "GRANTED", "DENIED"] as const;
export type AppealState = (typeof APPEAL_STATES)[number];

/** One standing appeal, as the student and admin endpoints both send it. */
export interface StandingAppeal {
  appealId: string;
  studentId: string;
  academicTermId: string;
  /** The term's label, such as "2025-2026 First Semester". */
  term: string;
  /** The tier the student appealed. */
  currentStanding: string;
  reason: string;
  state: AppealState;
  /** The Dean's remarks, once decided. */
  remarks: string | null;
  /** ISO timestamp of the decision, once decided. */
  resolvedAt: string | null;
  /** ISO timestamp the appeal was filed. */
  createdAt: string;
  studentNumber: string | null;
  studentName: string | null;
  programCode: string | null;
  department: string | null;
  college: string | null;
}

/** Like `parse.optionalString`, but an empty string is "nothing" too. */
export function blankToNull(value: unknown): string | null {
  return value === "" ? null : parse.optionalString(value);
}

export function parseStandingAppeal(value: unknown): StandingAppeal {
  const raw = parse.record(value);
  return {
    appealId: parse.string(raw.appealId),
    studentId: parse.string(raw.studentId),
    academicTermId: parse.string(raw.academicTermId),
    term: parse.string(raw.term),
    currentStanding: parse.string(raw.currentStanding),
    reason: parse.string(raw.reason),
    state: parse.oneOf(raw.state, APPEAL_STATES),
    remarks: blankToNull(raw.remarks),
    resolvedAt: blankToNull(raw.resolvedAt),
    createdAt: parse.string(raw.createdAt),
    studentNumber: blankToNull(raw.studentNumber),
    studentName: blankToNull(raw.studentName),
    programCode: blankToNull(raw.programCode),
    department: blankToNull(raw.department),
    college: blankToNull(raw.college),
  };
}

export function parseStandingAppeals(value: unknown): StandingAppeal[] {
  return parse.array(value).map(parseStandingAppeal);
}
