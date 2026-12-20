import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as parse from "../api/parse";

/**
 * Grade appeals (US-FORM-002, API PR #354). Contract: the API's `GradeAppealRead`,
 * `GradeAppealReviewRead`, `GradeAppealDecisionRead`, and `GradeAppealPage`; fields are camelCase.
 * The schema is not in schema.gen.ts yet, so the shapes are written here and parsed at the edge.
 */
export const GRADE_APPEAL_STATUSES = [
  "PENDING_FACULTY",
  "PENDING_CHAIR",
  "APPROVED",
  "REJECTED",
] as const;
export type GradeAppealStatus = (typeof GRADE_APPEAL_STATUSES)[number];

/** The student's words for each status: both pending steps read the same, never naming a reviewer. */
export const STUDENT_GRADE_APPEAL_STATUS_LABELS: Record<GradeAppealStatus, string> = {
  PENDING_FACULTY: "Pending Review",
  PENDING_CHAIR: "Pending Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/** The reviewers' words for each status (faculty and admin pages). */
export const REVIEW_GRADE_APPEAL_STATUS_LABELS: Record<GradeAppealStatus, string> = {
  PENDING_FACULTY: "Pending faculty",
  PENDING_CHAIR: "Pending chair",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export type GradeAppealDecisionKind = "APPROVE" | "REJECT";

/** The evidence limit (AC-FORM-002.4): one PDF, JPEG, or PNG up to 5 MB. */
export const GRADE_APPEAL_MAX_BYTES = 5 * 1024 * 1024;
export const GRADE_APPEAL_ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const GRADE_APPEAL_REASON_MAX = 4000;
export const GRADE_APPEAL_REMARKS_MAX = 4000;

/** One appeal as its student sees it: no reviewer name or id. */
export interface GradeAppeal {
  appealId: string;
  sectionId: string;
  academicTermId: string | null;
  courseCode: string | null;
  courseTitle: string | null;
  sectionName: string | null;
  postedMark: string;
  reason: string;
  status: GradeAppealStatus;
  remarks: string | null;
  decidedAt: string | null;
  escalatedAt: string | null;
  filedAt: string;
  evidenceContentType: string;
  evidenceSize: number;
  /** True once approved: the mark changes only through a Correction of Entry (AC-FORM-002.8). */
  correctionOfEntryRequired: boolean;
}

/** One appeal as its faculty member or an in-scope admin sees it. */
export interface GradeAppealReview extends GradeAppeal {
  studentId: string;
  studentNumber: string | null;
  studentName: string | null;
  department: string | null;
  college: string | null;
}

/** The decided appeal plus what the decider must do next, if anything. */
export interface GradeAppealDecisionResult extends GradeAppealReview {
  notice: string | null;
}

export interface GradeAppealPage {
  items: GradeAppealReview[];
  total: number;
  limit: number;
  offset: number;
}

export interface NewGradeAppeal {
  sectionId: string;
  reason: string;
  file: File;
}

export interface GradeAppealDecision {
  decision: GradeAppealDecisionKind;
  /** Required to reject: the API answers 422 DECISION_REMARKS_REQUIRED without it. */
  remarks?: string;
}

export interface PageQuery {
  limit?: number;
  offset?: number;
}

function blankToNull(value: unknown): string | null {
  return value === "" ? null : parse.optionalString(value);
}

export function parseGradeAppeal(value: unknown): GradeAppeal {
  const raw = parse.record(value);
  return {
    appealId: parse.string(raw.appealId),
    sectionId: parse.string(raw.sectionId),
    academicTermId: blankToNull(raw.academicTermId),
    courseCode: blankToNull(raw.courseCode),
    courseTitle: blankToNull(raw.courseTitle),
    sectionName: blankToNull(raw.sectionName),
    postedMark: parse.string(raw.postedMark),
    reason: parse.string(raw.reason),
    status: parse.oneOf(raw.status, GRADE_APPEAL_STATUSES),
    remarks: blankToNull(raw.remarks),
    decidedAt: blankToNull(raw.decidedAt),
    escalatedAt: blankToNull(raw.escalatedAt),
    filedAt: parse.string(raw.filedAt),
    evidenceContentType: parse.string(raw.evidenceContentType),
    evidenceSize: parse.nonNegativeInteger(raw.evidenceSize),
    correctionOfEntryRequired: raw.correctionOfEntryRequired === true,
  };
}

export function parseGradeAppealReview(value: unknown): GradeAppealReview {
  const raw = parse.record(value);
  return {
    ...parseGradeAppeal(raw),
    studentId: parse.string(raw.studentId),
    studentNumber: blankToNull(raw.studentNumber),
    studentName: blankToNull(raw.studentName),
    department: blankToNull(raw.department),
    college: blankToNull(raw.college),
  };
}

export function parseGradeAppealDecisionResult(value: unknown): GradeAppealDecisionResult {
  const raw = parse.record(value);
  return { ...parseGradeAppealReview(raw), notice: blankToNull(raw.notice) };
}

export function parseGradeAppealPage(value: unknown): GradeAppealPage {
  const raw = parse.record(value);
  return {
    items: parse.array(raw.items).map(parseGradeAppealReview),
    total: parse.nonNegativeInteger(raw.total),
    limit: parse.nonNegativeInteger(raw.limit),
    offset: parse.nonNegativeInteger(raw.offset),
  };
}

function pageQuery({ limit, offset }: PageQuery = {}): string {
  const params = new URLSearchParams();
  if (limit !== undefined) params.set("limit", String(limit));
  if (offset !== undefined) params.set("offset", String(offset));
  const text = params.toString();
  return text ? `?${text}` : "";
}

function decisionBody(input: GradeAppealDecision) {
  const remarks = input.remarks?.trim();
  return { decision: input.decision, ...(remarks ? { remarks } : {}) };
}

/** The field a refusal names (`file` or `reason`), when the API said. */
export function gradeAppealErrorField(error: unknown): "file" | "reason" | null {
  if (!(error instanceof ApiError)) return null;
  const field = error.details?.field;
  if (field === "file" || field === "reason") return field;
  if (error.code === "FILE_TOO_LARGE" || error.code === "UNSUPPORTED_MEDIA_TYPE") return "file";
  return null;
}

/** The open appeal's id on 409 GRADE_APPEAL_ALREADY_OPEN, else null. */
export function openGradeAppealId(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "GRADE_APPEAL_ALREADY_OPEN") return null;
  const id = error.details?.appealId;
  return typeof id === "string" && id ? id : null;
}

/** The student files an appeal on their own posted grade, and reads it back. */
export function createStudentGradeAppealsApi(client: ApiClient) {
  return {
    /**
     * POST multipart. 413 FILE_TOO_LARGE and 415 UNSUPPORTED_MEDIA_TYPE name `field: "file"`;
     * 422 VALIDATION_ERROR names `field: "reason"`; 409 GRADE_APPEAL_ALREADY_OPEN names `appealId`.
     */
    async file(accessToken: string, input: NewGradeAppeal): Promise<GradeAppeal> {
      const body = new FormData();
      body.set("sectionId", input.sectionId);
      body.set("reason", input.reason);
      body.set("file", input.file);
      return parseGradeAppeal(
        await client.request("/student/grade-appeals", { method: "POST", accessToken, body }),
      );
    },

    async get(accessToken: string, appealId: string, signal?: AbortSignal): Promise<GradeAppeal> {
      return parseGradeAppeal(
        await client.request(`/student/grade-appeals/${encodeURIComponent(appealId)}`, {
          method: "GET",
          accessToken,
          signal,
        }),
      );
    },
  };
}

const EVIDENCE_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** The name to save evidence under, the same one the API gives the file. */
export function gradeAppealEvidenceName(contentType: string): string {
  const extension = EVIDENCE_EXTENSIONS[contentType];
  return extension ? `grade-appeal-evidence.${extension}` : "grade-appeal-evidence";
}

/** GET the evidence file, for whoever may read that appeal; 404 for anyone else. */
function evidenceOf(client: ApiClient, portal: "faculty" | "admin") {
  return (accessToken: string, appealId: string): Promise<Blob> =>
    client.requestBlob(`/${portal}/grade-appeals/${encodeURIComponent(appealId)}/evidence`, {
      accessToken,
    });
}

/** The faculty member lists and decides appeals on the sections they teach. */
export function createFacultyGradeAppealsApi(client: ApiClient) {
  return {
    evidence: evidenceOf(client, "faculty"),

    async list(accessToken: string, query?: PageQuery, signal?: AbortSignal) {
      return parseGradeAppealPage(
        await client.request(`/faculty/grade-appeals${pageQuery(query)}`, {
          method: "GET",
          accessToken,
          signal,
        }),
      );
    },

    /** 409 REQUEST_ALREADY_DECIDED, 422 DECISION_REMARKS_REQUIRED. An approval carries `notice`. */
    async decide(accessToken: string, appealId: string, input: GradeAppealDecision) {
      return parseGradeAppealDecisionResult(
        await client.request(`/faculty/grade-appeals/${encodeURIComponent(appealId)}`, {
          method: "PATCH",
          accessToken,
          body: decisionBody(input),
        }),
      );
    },
  };
}

/**
 * The shared admin page. The API scopes the list (Chair: own department, Dean: own college,
 * Registrar: all; others 403). Only the Chair decides, and only Pending Chair appeals.
 */
export function createAdminGradeAppealsApi(client: ApiClient) {
  return {
    evidence: evidenceOf(client, "admin"),

    async list(accessToken: string, query?: PageQuery, signal?: AbortSignal) {
      return parseGradeAppealPage(
        await client.request(`/admin/grade-appeals${pageQuery(query)}`, {
          method: "GET",
          accessToken,
          signal,
        }),
      );
    },

    async decide(accessToken: string, appealId: string, input: GradeAppealDecision) {
      return parseGradeAppealDecisionResult(
        await client.request(`/admin/grade-appeals/${encodeURIComponent(appealId)}`, {
          method: "PATCH",
          accessToken,
          body: decisionBody(input),
        }),
      );
    },
  };
}

export type StudentGradeAppealsApi = ReturnType<typeof createStudentGradeAppealsApi>;
export type FacultyGradeAppealsApi = ReturnType<typeof createFacultyGradeAppealsApi>;
export type AdminGradeAppealsApi = ReturnType<typeof createAdminGradeAppealsApi>;
