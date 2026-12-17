import type { AdminPosition } from "@cbpupsis/shared/auth";

/**
 * Who may open "Academic calendar" and who may edit it. `/admin/me` returns the position, not the
 * permission list, so this mirrors the API: every admin reads the calendar (it is university-wide),
 * and only the Registrar holds ManageAcademicCalendar (BR-ENRL-002). Hiding the controls is UX
 * only: the API answers anyone else's write with 403.
 */
export const CALENDAR_READERS = ["chairperson", "dean", "registrar"] as const;

export function canReadCalendar(position: AdminPosition | string | undefined): boolean {
  return (CALENDAR_READERS as readonly string[]).includes(position ?? "");
}

export function canEditCalendar(position: AdminPosition | string | undefined): boolean {
  return position === "registrar";
}

export const calendarKeys = {
  all: ["academic-calendar"] as const,
  list: (owner: string | undefined) => [...calendarKeys.all, "list", owner] as const,
};
