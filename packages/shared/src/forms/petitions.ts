import type { ApiClient } from "../api/client";
import * as parse from "../api/parse";

/**
 * The student's "My requests" list (US-FORM-003, API PR #358): every request and petition they
 * filed, from every form, newest first. Contract: the API's `PetitionPage` and `PetitionItem`
 * (camelCase). Not in schema.gen.ts yet, so the shape is written here and parsed at the edge.
 */

/** The kinds the API lists today. It will add more (SHIFT, RECORDS), so `kind` stays a string. */
export const PETITION_KINDS = [
  "ADD_DROP",
  "OVERLOAD",
  "WAIVER",
  "GRADE_APPEAL",
  "STANDING_APPEAL",
] as const;
export type KnownPetitionKind = (typeof PETITION_KINDS)[number];

export const PETITION_KIND_LABELS: Record<KnownPetitionKind, string> = {
  ADD_DROP: "Add and drop",
  OVERLOAD: "Overload",
  WAIVER: "Prerequisite waiver",
  GRADE_APPEAL: "Grade appeal",
  STANDING_APPEAL: "Standing appeal",
};

export const PETITION_STATUSES = ["SUBMITTED", "PENDING_REVIEW", "APPROVED", "REJECTED"] as const;
export type PetitionStatus = (typeof PETITION_STATUSES)[number];

export const PETITION_STATUS_LABELS: Record<PetitionStatus, string> = {
  SUBMITTED: "Submitted",
  PENDING_REVIEW: "Pending review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/** The office a pending request waits at, in words. Never the reviewer's name. */
export const PETITION_STEP_LABELS: Record<string, string> = {
  PENDING_FACULTY: "Waiting for the faculty member",
  PENDING_CHAIR: "Waiting for the Department Chair",
  PENDING_DEAN: "Waiting for the College Dean",
  PENDING_VPAA: "Waiting for the Vice President for Academic Affairs",
};

export function isKnownPetitionKind(kind: string): kind is KnownPetitionKind {
  return (PETITION_KINDS as readonly string[]).includes(kind);
}

/** A kind's words; an unknown kind shows its raw label, never an error. */
export function petitionKindLabel(kind: string): string {
  return isKnownPetitionKind(kind) ? PETITION_KIND_LABELS[kind] : kind;
}

/** A step's words; an unknown step shows its raw label. */
export function petitionStepLabel(step: string): string {
  return PETITION_STEP_LABELS[step] ?? step;
}

export interface Petition {
  id: string;
  /** One of PETITION_KINDS, or a kind added to the API later. */
  kind: string;
  subject: string;
  /** ISO timestamp. */
  filedAt: string;
  status: PetitionStatus;
  /** The route step of a pending request, such as PENDING_CHAIR, else null. */
  step: string | null;
  decidedAt: string | null;
  remarks: string | null;
}

export interface PetitionPage {
  items: Petition[];
  total: number;
  limit: number;
  offset: number;
}

export interface PetitionQuery {
  kind?: string;
  status?: PetitionStatus;
  /** 1 to 50; the API's default is 20. */
  limit?: number;
  offset?: number;
}

function blankToNull(value: unknown): string | null {
  return value === "" ? null : parse.optionalString(value);
}

export function parsePetition(value: unknown): Petition {
  const raw = parse.record(value);
  return {
    id: parse.string(raw.id),
    kind: parse.string(raw.kind),
    subject: parse.string(raw.subject),
    filedAt: parse.string(raw.filedAt),
    status: parse.oneOf(raw.status, PETITION_STATUSES),
    step: blankToNull(raw.step),
    decidedAt: blankToNull(raw.decidedAt),
    remarks: blankToNull(raw.remarks),
  };
}

export function parsePetitionPage(value: unknown): PetitionPage {
  const raw = parse.record(value);
  return {
    items: parse.array(raw.items).map(parsePetition),
    total: parse.nonNegativeInteger(raw.total),
    limit: parse.nonNegativeInteger(raw.limit),
    offset: parse.nonNegativeInteger(raw.offset),
  };
}

/** GET /student/petitions. 400 INVALID_INPUT names the bad filter in `field`. */
export function createStudentPetitionsApi(client: ApiClient) {
  return {
    async list(
      accessToken: string,
      query: PetitionQuery = {},
      signal?: AbortSignal,
    ): Promise<PetitionPage> {
      const params = new URLSearchParams();
      if (query.kind) params.set("kind", query.kind);
      if (query.status) params.set("status", query.status);
      if (query.limit !== undefined) params.set("limit", String(query.limit));
      if (query.offset !== undefined) params.set("offset", String(query.offset));
      const text = params.toString();
      return parsePetitionPage(
        await client.request(`/student/petitions${text ? `?${text}` : ""}`, {
          method: "GET",
          accessToken,
          signal,
        }),
      );
    },
  };
}

export type StudentPetitionsApi = ReturnType<typeof createStudentPetitionsApi>;
