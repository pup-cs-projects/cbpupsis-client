import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as p from "../api/parse";

/**
 * The student's faculty evaluations (US-FORM-001, API #109).
 * Contract: `GET` and `POST /student/evaluations`. The API's docs/openapi.json does not carry
 * these routes yet, so the types below are written by hand from the API's evaluations schemas.
 * Nothing here, sent or received, names the student: the access token says who is asking, and
 * the API keeps the "evaluated" mark apart from the answers (AC-FORM-001.3).
 */

export interface EvaluationPeriod {
  id: string;
  academicTermId: string;
  /** UTC instants, as the API sends them. */
  opensAt: string;
  closesAt: string;
  isOpen: boolean;
}

export interface EvaluationQuestion {
  /** The key a rating is sent under. */
  id: string;
  text: string;
}

export interface RatingScale {
  min: number;
  max: number;
}

export interface EvaluableSection {
  sectionId: string;
  sectionName: string;
  courseCode: string | null;
  courseTitle: string | null;
  instructorName: string | null;
  evaluated: boolean;
}

export interface StudentEvaluations {
  /** The open period, else the next one, else the last one; null when none is set up. */
  period: EvaluationPeriod | null;
  questions: EvaluationQuestion[];
  scale: RatingScale;
  /** Empty when `period` is null. */
  sections: EvaluableSection[];
}

export interface EvaluationSubmission {
  sectionId: string;
  /** A rating for every question id, and nothing else. */
  ratings: Record<string, number>;
  /** Up to 2000 characters; null when the student leaves it blank. */
  comment: string | null;
}

export interface EvaluationSubmitted {
  sectionId: string;
  evaluated: true;
}

/** The longest comment the API accepts. */
export const EVALUATION_COMMENT_MAX_LENGTH = 2000;

/** The error codes the submit call answers with, beyond validation. */
export const EVALUATION_ERRORS = {
  alreadySubmitted: "EVALUATION_ALREADY_SUBMITTED",
  periodClosed: "EVALUATION_PERIOD_CLOSED",
  notEnrolled: "RESOURCE_NOT_FOUND",
} as const;

function parsePeriod(value: unknown): EvaluationPeriod | null {
  if (value === null || value === undefined) return null;
  const raw = p.record(value);
  return {
    id: p.string(raw.id),
    academicTermId: p.string(raw.academicTermId),
    opensAt: p.string(raw.opensAt),
    closesAt: p.string(raw.closesAt),
    isOpen: p.boolean(raw.isOpen),
  };
}

function parseQuestion(value: unknown): EvaluationQuestion {
  const raw = p.record(value);
  return { id: p.string(raw.id), text: p.string(raw.text) };
}

function parseSection(value: unknown): EvaluableSection {
  const raw = p.record(value);
  return {
    sectionId: p.string(raw.sectionId),
    sectionName: p.string(raw.sectionName),
    courseCode: p.optionalString(raw.courseCode),
    courseTitle: p.optionalString(raw.courseTitle),
    instructorName: p.optionalString(raw.instructorName),
    evaluated: p.boolean(raw.evaluated),
  };
}

function parseScale(value: unknown): RatingScale {
  const raw = p.record(value);
  const min = p.positiveNumber(raw.min);
  const max = p.positiveNumber(raw.max);
  if (!Number.isInteger(min) || !Number.isInteger(max) || max <= min) p.invalid();
  return { min, max };
}

export function parseStudentEvaluations(value: unknown): StudentEvaluations {
  const raw = p.record(value);
  return {
    period: parsePeriod(raw.period),
    questions: p.array(raw.questions).map(parseQuestion),
    scale: raw.scale === undefined ? { min: 1, max: 5 } : parseScale(raw.scale),
    sections: p.array(raw.sections).map(parseSection),
  };
}

/**
 * The dates a refused submission names (403 `EVALUATION_PERIOD_CLOSED`). Either may be null
 * when the term has no period set up.
 */
export function closedPeriodDates(error: unknown): {
  opensAt: string | null;
  closesAt: string | null;
} {
  if (!(error instanceof ApiError)) return { opensAt: null, closesAt: null };
  const read = (key: string) => {
    const value = error.details?.[key];
    return typeof value === "string" && value ? value : null;
  };
  return { opensAt: read("opensAt"), closesAt: read("closesAt") };
}

const root = "/student/evaluations";

export function createStudentEvaluationsApi(client: ApiClient) {
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<StudentEvaluations> {
      return parseStudentEvaluations(
        await client.request(root, { method: "GET", accessToken, signal }),
      );
    },

    async submit(
      accessToken: string,
      submission: EvaluationSubmission,
    ): Promise<EvaluationSubmitted> {
      const comment = submission.comment?.trim() || null;
      const raw = p.record(
        await client.request(root, {
          method: "POST",
          accessToken,
          body: { sectionId: submission.sectionId, ratings: submission.ratings, comment },
        }),
      );
      if (raw.evaluated !== true) p.invalid();
      return { sectionId: p.string(raw.sectionId), evaluated: true };
    },
  };
}

export type StudentEvaluationsApi = ReturnType<typeof createStudentEvaluationsApi>;
