import type { ApiClient } from "../api/client";
import * as parse from "../api/parse";
import {
  APPEALABLE_STANDING_TIERS,
  blankToNull,
  parseStandingAppeal,
  parseStandingAppeals,
  type StandingAppeal,
} from "./common";

/** GET /student/standing: the stored result, never recomputed on read. */
export interface StudentStanding {
  /** One of the six tiers, such as "Probation". */
  standing: string;
  /** Units taken off next term's load ceiling: 0, 3, or 6. */
  unitReduction: number;
  /**
   * Percent of the term's units failed, two places ("15.00"). Null when no term is completed
   * yet: "not evaluated", never 0 (AC-ACAD-001.8).
   */
  deficiencyPercentage: string | null;
  /** The API's sentence on what the tier means. */
  consequence: string;
  academicTermId: string | null;
  /** The evaluated term's label. */
  term: string | null;
  /** ISO timestamp of the computation. */
  computedAt: string | null;
  /**
   * Whether the student may file an appeal now. The API's `appealAvailable` when it sends one;
   * otherwise whether the tier is one of APPEALABLE_STANDING_TIERS.
   */
  appealAvailable: boolean;
}

export interface NewStandingAppeal {
  /** The academic term's id (or its "<academicYear>-<semester>" label). */
  term: string;
  /** Why the student appeals: required, at most 2000 characters. */
  reason: string;
  /** Optional https link to a supporting document (for example a shared drive file). */
  supportingDocUrl?: string;
}

/** Pydantic sends a Decimal as a string ("15.00"); accept a number too. */
function percentage(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n.toFixed(2) : parse.invalid();
}

export function parseStudentStanding(value: unknown): StudentStanding {
  const raw = parse.record(value);
  const standing = parse.string(raw.standing);
  return {
    standing,
    unitReduction: parse.nonNegativeInteger(raw.unitReduction),
    deficiencyPercentage: percentage(raw.deficiencyPercentage),
    consequence: typeof raw.consequence === "string" ? raw.consequence : parse.invalid(),
    academicTermId: blankToNull(raw.academicTermId),
    term: blankToNull(raw.term),
    computedAt: blankToNull(raw.computedAt),
    appealAvailable:
      raw.appealAvailable === undefined || raw.appealAvailable === null
        ? (APPEALABLE_STANDING_TIERS as readonly string[]).includes(standing)
        : parse.boolean(raw.appealAvailable),
  };
}

/** The signed-in student's standing and their own appeals (US-ACAD-001). */
export function createStudentStandingApi(client: ApiClient) {
  return {
    async standing(accessToken: string, signal?: AbortSignal): Promise<StudentStanding> {
      return parseStudentStanding(
        await client.request("/student/standing", { method: "GET", accessToken, signal }),
      );
    },

    /** Their appeals, newest first. */
    async appeals(accessToken: string, signal?: AbortSignal): Promise<StandingAppeal[]> {
      return parseStandingAppeals(
        await client.request("/student/standing-appeals", { method: "GET", accessToken, signal }),
      );
    },

    /**
     * File an appeal: 201 with state PENDING_REVIEW. 409 ACAD_APPEAL_NOT_ALLOWED for Good
     * Standing, 409 ACAD_APPEAL_ALREADY_OPEN when one is already open for the term.
     */
    async appeal(accessToken: string, input: NewStandingAppeal): Promise<StandingAppeal> {
      return parseStandingAppeal(
        await client.request("/student/standing-appeals", {
          method: "POST",
          accessToken,
          body: {
            term: input.term,
            reason: input.reason,
            ...(input.supportingDocUrl ? { supportingDocUrl: input.supportingDocUrl } : {}),
          },
        }),
      );
    },
  };
}

export type StudentStandingApi = ReturnType<typeof createStudentStandingApi>;
