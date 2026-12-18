import type { ApiClient } from "../api/client";
import * as parse from "../api/parse";

export { holdLabel, holdsFromDetails, type FormHold } from "./holds";

/**
 * Shift requests (US-FORM-004, API pup-cs-projects/cbpupsis-api#204). Contract: the API's
 * docs/openapi.json (`ShiftRequestRead`, `ShiftRequestCreate`, `ShiftRequestDecision`); fields
 * are camelCase. The route runs in order: the current college's Dean releases, the target
 * college's Dean accepts, then the Registrar applies. A Dean may reject at either Dean step.
 */
export const SHIFT_REQUEST_STATES = [
  "PENDING_RELEASE",
  "PENDING_ACCEPTANCE",
  "PENDING_REGISTRAR",
  "APPLIED",
  "REJECTED",
] as const;
export type ShiftRequestState = (typeof SHIFT_REQUEST_STATES)[number];

/** The states a request is still moving through; a student may hold only one at a time. */
export const OPEN_SHIFT_REQUEST_STATES: readonly ShiftRequestState[] = [
  "PENDING_RELEASE",
  "PENDING_ACCEPTANCE",
  "PENDING_REGISTRAR",
];

/** Each state's name, as text beside its icon on every page. */
export const SHIFT_STATE_LABELS: Record<ShiftRequestState, string> = {
  PENDING_RELEASE: "Pending release",
  PENDING_ACCEPTANCE: "Pending acceptance",
  PENDING_REGISTRAR: "Pending Registrar",
  APPLIED: "Applied",
  REJECTED: "Rejected",
};

/** Who acts next, or what happened, for each state. */
export const SHIFT_STATE_STEPS: Record<ShiftRequestState, string> = {
  PENDING_RELEASE: "Waiting for the Dean of the current college to release it.",
  PENDING_ACCEPTANCE: "Waiting for the Dean of the target college to accept it.",
  PENDING_REGISTRAR: "Accepted. Waiting for the Registrar to apply it.",
  APPLIED: "Applied. The program and curriculum change from the next term.",
  REJECTED: "Rejected. This request is closed.",
};

/** "at release", for a request rejected at that step. */
export function rejectedStepLabel(step: string | null): string | null {
  if (step === "PENDING_RELEASE") return "at release";
  if (step === "PENDING_ACCEPTANCE") return "at acceptance";
  if (step === "PENDING_REGISTRAR") return "at the Registrar";
  return null;
}

export type ShiftDecision = "RELEASE" | "ACCEPT" | "APPLY" | "REJECT";

/** One shift request, as the student and admin endpoints both send it. */
export interface ShiftRequest {
  requestId: string;
  studentId: string;
  studentNumber: string | null;
  studentName: string | null;
  currentProgramCode: string | null;
  currentProgramName: string | null;
  /** The college of the current program, in the same form as the admin's `collegeId`. */
  currentCollege: string | null;
  targetProgramCode: string | null;
  targetProgramName: string | null;
  /** The college of the target program, in the same form as the admin's `collegeId`. */
  targetCollege: string | null;
  reason: string;
  state: ShiftRequestState;
  /** The latest step's remarks (the rejection's, once rejected). */
  remarks: string | null;
  /** The step a rejected request was at, such as "PENDING_RELEASE". */
  rejectedStep: string | null;
  /** ISO timestamp the request was filed. */
  createdAt: string;
}

/** A program the student may shift to (`ShiftTargetProgramRead`). */
export interface ShiftTargetProgram {
  id: string;
  /** Sent back as `targetProgramCode` when filing. */
  code: string;
  name: string;
  department: string;
  /** The owning college, or null when the program has none on record. */
  college: string | null;
}

export function parseShiftTargetPrograms(value: unknown): ShiftTargetProgram[] {
  return parse.array(value).map((item) => {
    const raw = parse.record(item);
    return {
      id: parse.string(raw.id),
      code: parse.string(raw.code),
      name: parse.string(raw.name),
      department: parse.string(raw.department),
      college: blankToNull(raw.college),
    };
  });
}

/** "BSA: Bachelor of Science in Accountancy (College of Accountancy and Finance)" */
export function shiftTargetLabel(program: ShiftTargetProgram): string {
  const base = `${program.code}: ${program.name}`;
  return program.college ? `${base} (${program.college})` : base;
}

export interface NewShiftRequest {
  targetProgramCode: string;
  reason: string;
}

export interface ShiftRequestDecisionInput {
  decision: ShiftDecision;
  /** Required to reject: the API answers 422 DECISION_REMARKS_REQUIRED without it. */
  remarks?: string;
}

function blankToNull(value: unknown): string | null {
  return value === "" ? null : parse.optionalString(value);
}

export function parseShiftRequest(value: unknown): ShiftRequest {
  const raw = parse.record(value);
  return {
    requestId: parse.string(raw.requestId ?? raw.id),
    studentId: parse.string(raw.studentId),
    studentNumber: blankToNull(raw.studentNumber),
    studentName: blankToNull(raw.studentName),
    currentProgramCode: blankToNull(raw.currentProgramCode),
    currentProgramName: blankToNull(raw.currentProgramName),
    currentCollege: blankToNull(raw.currentCollege),
    targetProgramCode: blankToNull(raw.targetProgramCode),
    targetProgramName: blankToNull(raw.targetProgramName),
    targetCollege: blankToNull(raw.targetCollege),
    reason: parse.string(raw.reason),
    state: parse.oneOf(raw.state, SHIFT_REQUEST_STATES),
    remarks: blankToNull(raw.remarks),
    rejectedStep: blankToNull(raw.rejectedStep),
    createdAt: parse.string(raw.createdAt),
  };
}

export function parseShiftRequests(value: unknown): ShiftRequest[] {
  return parse.array(value).map(parseShiftRequest);
}

/**
 * The student's shift requests. POST answers 409 SHIFT_HOLD_OPEN (with `details.holds`),
 * 409 SHIFT_REQUEST_ALREADY_OPEN (with `details.requestId`), or 404 RESOURCE_NOT_FOUND for an
 * unknown target program.
 */
export function createStudentShiftRequestsApi(client: ApiClient) {
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<ShiftRequest[]> {
      return parseShiftRequests(
        await client.request("/student/shift-requests", { method: "GET", accessToken, signal }),
      );
    },

    /** Active programs other than the student's own, ordered by code. */
    async programs(accessToken: string, signal?: AbortSignal): Promise<ShiftTargetProgram[]> {
      return parseShiftTargetPrograms(
        await client.request("/student/shift-requests/programs", {
          method: "GET",
          accessToken,
          signal,
        }),
      );
    },

    async file(accessToken: string, input: NewShiftRequest): Promise<ShiftRequest> {
      return parseShiftRequest(
        await client.request("/student/shift-requests", {
          method: "POST",
          accessToken,
          body: { targetProgramCode: input.targetProgramCode, reason: input.reason },
        }),
      );
    },
  };
}

export type StudentShiftRequestsApi = ReturnType<typeof createStudentShiftRequestsApi>;

/**
 * The shared admin "Shift requests" page. The API scopes the list to the caller (Dean: leaving
 * or entering their college, Chair: their department, Registrar: all) and answers an
 * out-of-scope id with 404 RESOURCE_NOT_FOUND (AC-FORM-004.7).
 */
export function createAdminShiftRequestsApi(client: ApiClient) {
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<ShiftRequest[]> {
      return parseShiftRequests(
        await client.request("/admin/shift-requests", { method: "GET", accessToken, signal }),
      );
    },

    /**
     * 409 APPROVAL_OUT_OF_ORDER at another step, 409 REQUEST_ALREADY_DECIDED once applied or
     * rejected, 422 DECISION_REMARKS_REQUIRED for a rejection without remarks.
     */
    async decide(
      accessToken: string,
      requestId: string,
      input: ShiftRequestDecisionInput,
    ): Promise<ShiftRequest> {
      return parseShiftRequest(
        await client.request(`/admin/shift-requests/${encodeURIComponent(requestId)}`, {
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

export type AdminShiftRequestsApi = ReturnType<typeof createAdminShiftRequestsApi>;
