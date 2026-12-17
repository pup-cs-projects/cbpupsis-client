import type { ApiClient } from "../api/client";
import * as parse from "../api/parse";

export { holdLabel, holdsFromDetails, type FormHold } from "./holds";

/**
 * Records requests: the official transcript and the Certificate of Honorable Dismissal
 * (US-FORM-005, API pup-cs-projects/cbpupsis-api#206). Contract: the API's docs/openapi.json
 * (`RecordsRequestRead`, `AdminRecordsRequestRead`, `RecordsRequestCreate`,
 * `RecordsRequestDecision`); fields are camelCase. Only the Registrar issues or rejects, and
 * issuing is refused while the student has an open hold.
 */
export const RECORDS_REQUEST_TYPES = ["TRANSCRIPT", "HONORABLE_DISMISSAL"] as const;
export type RecordsRequestType = (typeof RECORDS_REQUEST_TYPES)[number];

export const RECORDS_REQUEST_STATES = ["PENDING_CLEARANCE", "ISSUED", "REJECTED"] as const;
export type RecordsRequestState = (typeof RECORDS_REQUEST_STATES)[number];

export type RecordsDecision = "ISSUE" | "REJECT";

/** The API's limit on `purpose` (records_requests PURPOSE_MAX_LENGTH). */
export const RECORDS_PURPOSE_MAX = 500;

export const RECORDS_TYPE_LABELS: Record<RecordsRequestType, string> = {
  TRANSCRIPT: "Official transcript of records",
  HONORABLE_DISMISSAL: "Certificate of Honorable Dismissal",
};

/** Each state's name, as text beside its icon on every page. */
export const RECORDS_STATE_LABELS: Record<RecordsRequestState, string> = {
  PENDING_CLEARANCE: "Pending clearance",
  ISSUED: "Issued",
  REJECTED: "Rejected",
};

/** One records request, as the student endpoints send it. */
export interface RecordsRequest {
  requestId: string;
  studentId: string;
  type: RecordsRequestType;
  purpose: string;
  state: RecordsRequestState;
  /** The Registrar's remarks, once decided. */
  remarks: string | null;
  /** The code anyone can check the issued document with. */
  verificationCode: string | null;
  issuedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
}

/** One records request, as the admin endpoints send it: with who the student is. */
export interface AdminRecordsRequest extends RecordsRequest {
  studentNumber: string | null;
  studentName: string | null;
  programCode: string | null;
  department: string | null;
  college: string | null;
}

export interface NewRecordsRequest {
  type: RecordsRequestType;
  purpose: string;
}

export interface RecordsDecisionInput {
  decision: RecordsDecision;
  /** Required to reject: the API answers 422 DECISION_REMARKS_REQUIRED without it. */
  remarks?: string;
}

function blankToNull(value: unknown): string | null {
  return value === "" ? null : parse.optionalString(value);
}

export function parseRecordsRequest(value: unknown): RecordsRequest {
  const raw = parse.record(value);
  return {
    requestId: parse.string(raw.requestId),
    studentId: parse.string(raw.studentId),
    type: parse.oneOf(raw.type, RECORDS_REQUEST_TYPES),
    purpose: parse.string(raw.purpose),
    state: parse.oneOf(raw.state, RECORDS_REQUEST_STATES),
    remarks: blankToNull(raw.remarks),
    verificationCode: blankToNull(raw.verificationCode),
    issuedAt: blankToNull(raw.issuedAt),
    decidedAt: blankToNull(raw.decidedAt),
    createdAt: parse.string(raw.createdAt),
  };
}

export function parseAdminRecordsRequest(value: unknown): AdminRecordsRequest {
  const raw = parse.record(value);
  return {
    ...parseRecordsRequest(raw),
    studentNumber: blankToNull(raw.studentNumber),
    studentName: blankToNull(raw.studentName),
    programCode: blankToNull(raw.programCode),
    department: blankToNull(raw.department),
    college: blankToNull(raw.college),
  };
}

/**
 * The student's records requests. The document download answers 409
 * RECORDS_DOCUMENT_NOT_ISSUED before issue and 404 RESOURCE_NOT_FOUND to anyone but the owner.
 */
export function createStudentRecordsRequestsApi(client: ApiClient) {
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<RecordsRequest[]> {
      return parse
        .array(
          await client.request("/student/records-requests", {
            method: "GET",
            accessToken,
            signal,
          }),
        )
        .map(parseRecordsRequest);
    },

    async file(accessToken: string, input: NewRecordsRequest): Promise<RecordsRequest> {
      return parseRecordsRequest(
        await client.request("/student/records-requests", {
          method: "POST",
          accessToken,
          body: { type: input.type, purpose: input.purpose },
        }),
      );
    },

    /** The issued PDF (AC-FORM-005.3). */
    async document(accessToken: string, requestId: string): Promise<Blob> {
      return client.requestBlob(
        `/student/records-requests/${encodeURIComponent(requestId)}/document`,
        { accessToken },
      );
    },
  };
}

export type StudentRecordsRequestsApi = ReturnType<typeof createStudentRecordsRequestsApi>;

/**
 * The shared admin "Records requests" page. The API scopes the list to the caller (Registrar:
 * all, Dean: their college, Chair: their department) and lets only the Registrar decide
 * (AC-FORM-005.7).
 */
export function createAdminRecordsRequestsApi(client: ApiClient) {
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<AdminRecordsRequest[]> {
      return parse
        .array(
          await client.request("/admin/records-requests", { method: "GET", accessToken, signal }),
        )
        .map(parseAdminRecordsRequest);
    },

    /**
     * 409 RECORDS_CLEARANCE_INCOMPLETE (with `details.holds`) while the student has an open hold,
     * 409 REQUEST_ALREADY_DECIDED once decided, 422 DECISION_REMARKS_REQUIRED for a rejection
     * without remarks, 503 RECORDS_DOCUMENT_UNAVAILABLE when the PDF cannot be made.
     */
    async decide(
      accessToken: string,
      requestId: string,
      input: RecordsDecisionInput,
    ): Promise<AdminRecordsRequest> {
      return parseAdminRecordsRequest(
        await client.request(`/admin/records-requests/${encodeURIComponent(requestId)}`, {
          method: "PATCH",
          accessToken,
          body: {
            decision: input.decision,
            ...(input.remarks ? { remarks: input.remarks } : {}),
          },
        }),
      );
    },
  };
}

export type AdminRecordsRequestsApi = ReturnType<typeof createAdminRecordsRequestsApi>;
