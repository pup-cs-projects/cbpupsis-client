import type { AdminPosition } from "@cbpupsis/shared/auth";
import type { ShiftDecision, ShiftRequest } from "@cbpupsis/shared/forms/shift-requests";

/**
 * Who may open "Shift requests" and who may act. `/admin/me` returns the position, not the
 * permission list, so this mirrors the API's policies (iam/constants.py): ReadShiftRequest goes
 * to Chair, Dean, and Registrar; DecideShiftRequest to the Dean and the Registrar. Hiding the
 * link and buttons is UX only: the API scopes the list itself, refuses a step out of order with
 * 409 APPROVAL_OUT_OF_ORDER, and answers anyone else with 403. The page never filters rows.
 */
export const SHIFT_REQUEST_READERS = ["chairperson", "dean", "registrar"] as const;

export function canReadShiftRequests(position: AdminPosition | string | undefined): boolean {
  return (SHIFT_REQUEST_READERS as readonly string[]).includes(position ?? "");
}

export function canDecideShiftRequests(position: AdminPosition | string | undefined): boolean {
  return position === "dean" || position === "registrar";
}

/**
 * The buttons a row shows for this admin, matching the API's step check (shift_requests
 * service.decide_shift_request): the Dean of the current college releases or rejects a request
 * pending release, the Dean of the target college accepts or rejects one pending acceptance,
 * and the Registrar applies one pending the Registrar. Every other pairing shows none.
 */
export function shiftActionsFor(
  admin: { position: string | undefined; collegeId: string | null | undefined },
  request: ShiftRequest,
): ShiftDecision[] {
  const { position, collegeId } = admin;
  if (position === "dean" && collegeId) {
    if (request.state === "PENDING_RELEASE" && request.currentCollege === collegeId)
      return ["RELEASE", "REJECT"];
    if (request.state === "PENDING_ACCEPTANCE" && request.targetCollege === collegeId)
      return ["ACCEPT", "REJECT"];
  }
  if (position === "registrar" && request.state === "PENDING_REGISTRAR") return ["APPLY"];
  return [];
}

/** Whose requests the API returns for this position (AC-FORM-004.7). */
export function shiftScopeLabel(position: string | undefined): string {
  if (position === "chairperson")
    return "Shift requests of students in your department. You can read them only.";
  if (position === "dean")
    return "Shift requests leaving or entering your college. Release the ones leaving it and accept the ones entering it.";
  return "Shift requests from every college. Apply each one once both Deans have acted.";
}

export const shiftRequestKeys = {
  all: ["shift-requests"] as const,
  list: (owner: string | undefined) => [...shiftRequestKeys.all, "list", owner] as const,
};
