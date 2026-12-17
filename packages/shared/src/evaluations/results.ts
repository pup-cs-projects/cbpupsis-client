import type { ApiClient } from "../api/client";
import * as p from "../api/parse";

/**
 * Anonymous faculty evaluation results (US-FORM-001, API #109): one section for its instructor,
 * and a page of sections for a Chair (their department) or a Dean (their college).
 * Contract: `GET /faculty/sections/{section_id}/evaluation-results` and
 * `GET /admin/evaluation-results`. The API's docs/openapi.json does not carry these routes yet,
 * so the types below are written by hand from the API's evaluations schemas.
 * The API returns totals and comments only, never a student name or id (AC-FORM-001.5), and the
 * admin page is scoped by the API, never filtered here.
 */

/** The rating keys the API counts, lowest first. */
export const RATING_VALUES = ["1", "2", "3", "4", "5"] as const;
export type RatingValue = (typeof RATING_VALUES)[number];

export interface QuestionResult {
  questionId: string;
  text: string;
  /** How many answers gave each rating; every key is present. */
  counts: Record<RatingValue, number>;
  average: number;
}

export interface SectionEvaluationResult {
  sectionId: string;
  sectionName: string;
  academicTermId: string;
  courseCode: string | null;
  courseTitle: string | null;
  instructorName: string | null;
  responseCount: number;
  minimumResponses: number;
  /** True below `minimumResponses`: then `questions` and `comments` are empty (AC-FORM-001.8). */
  insufficientResponses: boolean;
  questions: QuestionResult[];
  /** Unattributed, in the order the API sends them. */
  comments: string[];
}

export interface EvaluationResultPage {
  items: SectionEvaluationResult[];
  total: number;
  limit: number;
  offset: number;
}

export interface EvaluationResultFilters {
  sectionId?: string;
  termId?: string;
  limit?: number;
  offset?: number;
}

function finiteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : p.invalid();
}

function parseQuestion(value: unknown): QuestionResult {
  const raw = p.record(value);
  const counts = p.record(raw.counts);
  return {
    questionId: p.string(raw.questionId),
    text: p.string(raw.text),
    counts: Object.fromEntries(
      RATING_VALUES.map((rating) => [rating, p.nonNegativeInteger(counts[rating])]),
    ) as Record<RatingValue, number>,
    average: finiteNumber(raw.average),
  };
}

export function parseEvaluationResult(value: unknown): SectionEvaluationResult {
  const raw = p.record(value);
  const insufficientResponses = p.boolean(raw.insufficientResponses);
  return {
    sectionId: p.string(raw.sectionId),
    sectionName: p.string(raw.sectionName),
    academicTermId: p.string(raw.academicTermId),
    courseCode: p.optionalString(raw.courseCode),
    courseTitle: p.optionalString(raw.courseTitle),
    instructorName: p.optionalString(raw.instructorName),
    responseCount: p.nonNegativeInteger(raw.responseCount),
    minimumResponses: p.nonNegativeInteger(raw.minimumResponses),
    insufficientResponses,
    // Too few answers: show nothing, even if a future API sent something by mistake.
    questions: insufficientResponses ? [] : p.array(raw.questions).map(parseQuestion),
    comments: insufficientResponses ? [] : p.array(raw.comments).map(p.string),
  };
}

export function parseEvaluationResultPage(value: unknown): EvaluationResultPage {
  const raw = p.record(value);
  return {
    items: p.array(raw.items).map(parseEvaluationResult),
    total: p.nonNegativeInteger(raw.total),
    limit: p.positiveNumber(raw.limit),
    offset: p.nonNegativeInteger(raw.offset),
  };
}

/** The admin query string. Empty filters are left out. */
export function evaluationResultsQuery(filters: EvaluationResultFilters): string {
  const params = new URLSearchParams();
  const sectionId = filters.sectionId?.trim();
  const termId = filters.termId?.trim();
  if (sectionId) params.set("sectionId", sectionId);
  if (termId) params.set("termId", termId);
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));
  if (filters.offset !== undefined) params.set("offset", String(filters.offset));
  return params.size ? `?${params}` : "";
}

export function createFacultyEvaluationResultsApi(client: ApiClient) {
  return {
    async section(
      accessToken: string,
      sectionId: string,
      signal?: AbortSignal,
    ): Promise<SectionEvaluationResult> {
      const path = `/faculty/sections/${encodeURIComponent(sectionId)}/evaluation-results`;
      return parseEvaluationResult(
        await client.request(path, { method: "GET", accessToken, signal }),
      );
    },
  };
}

export function createAdminEvaluationResultsApi(client: ApiClient) {
  return {
    async list(
      accessToken: string,
      filters: EvaluationResultFilters = {},
      signal?: AbortSignal,
    ): Promise<EvaluationResultPage> {
      const path = `/admin/evaluation-results${evaluationResultsQuery(filters)}`;
      return parseEvaluationResultPage(
        await client.request(path, { method: "GET", accessToken, signal }),
      );
    },
  };
}

export type FacultyEvaluationResultsApi = ReturnType<typeof createFacultyEvaluationResultsApi>;
export type AdminEvaluationResultsApi = ReturnType<typeof createAdminEvaluationResultsApi>;
