import type { Session } from "@cbpupsis/shared/auth";
import {
  createAcademicCalendarApi,
  type AcademicCalendarApi,
  type PeriodExtensionInput,
  type TermCalendarInput,
} from "@cbpupsis/shared/calendar";
import { apiClient, session } from "../../lib/auth";

export function createCalendarDataSource(
  api: AcademicCalendarApi,
  auth: Pick<Session, "authorized">,
) {
  return {
    list: (signal?: AbortSignal) => auth.authorized((token) => api.list(token, signal)),
    create: (input: TermCalendarInput) => auth.authorized((token) => api.create(token, input)),
    update: (termId: string, input: TermCalendarInput) =>
      auth.authorized((token) => api.update(token, termId, input)),
    extend: (termId: string, input: PeriodExtensionInput) =>
      auth.authorized((token) => api.extend(token, termId, input)),
  };
}

export type CalendarDataSource = ReturnType<typeof createCalendarDataSource>;

export const calendarDataSource = createCalendarDataSource(
  createAcademicCalendarApi(apiClient),
  session,
);
