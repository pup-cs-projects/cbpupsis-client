import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as p from "../api/parse";

/**
 * The academic calendar (US-ACAD-003). Dates are Philippine calendar dates ("2026-08-03"); each
 * end date covers the whole day through 23:59:59 Asia/Manila. Everyone signed in reads the
 * current and next term; only the Registrar writes, through the admin routes.
 */
export const ENROLLMENT_PERIOD_TYPES = ["EARLY", "REGULAR", "LATE"] as const;
export type EnrollmentPeriodType = (typeof ENROLLMENT_PERIOD_TYPES)[number];
export const CALENDAR_PERIODS = [
  "EARLY",
  "REGULAR",
  "LATE",
  "ADD_DROP",
  "GRADE_SUBMISSION",
] as const;
export type CalendarPeriod = (typeof CALENDAR_PERIODS)[number];

export interface EnrollmentPeriod {
  type: EnrollmentPeriodType;
  start: string;
  end: string;
  isOpen: boolean;
}
export interface CalendarHoliday {
  name: string;
  start: string;
  end: string | null;
}
export interface TermCalendar {
  termId: string;
  academicYear: string;
  semester: string;
  isCurrent: boolean;
  termStart: string;
  termEnd: string;
  finalExamsStart: string | null;
  enrollmentPeriods: EnrollmentPeriod[];
  addDropDeadline: string | null;
  gradeSubmissionDeadline: string | null;
  holidays: CalendarHoliday[];
}
export interface CurrentCalendar {
  current: TermCalendar | null;
  next: TermCalendar | null;
}
/** The body of POST and PUT /admin/academic-calendar/terms. */
export interface TermCalendarInput {
  academicYear: string;
  semester: string;
  isCurrent: boolean;
  termStart: string;
  termEnd: string;
  finalExamsStart: string;
  enrollmentPeriods: { type: EnrollmentPeriodType; start: string; end: string }[];
  addDropDeadline: string;
  gradeSubmissionDeadline: string;
  holidays: { name: string; start: string; end: string | null }[];
}
export interface PeriodExtensionInput {
  period: CalendarPeriod;
  newEnd: string;
  reason: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function date(value: unknown): string {
  const text = p.string(value);
  return DATE.test(text) ? text : p.invalid();
}
const optionalDate = (value: unknown) =>
  value === null || value === undefined ? null : date(value);

export function parseTermCalendar(value: unknown): TermCalendar {
  const row = p.record(value);
  return {
    termId: p.string(row.termId),
    academicYear: p.string(row.academicYear),
    semester: p.string(row.semester),
    isCurrent: p.boolean(row.isCurrent),
    termStart: date(row.termStart),
    termEnd: date(row.termEnd),
    finalExamsStart: optionalDate(row.finalExamsStart),
    enrollmentPeriods: p.array(row.enrollmentPeriods).map((item) => {
      const period = p.record(item);
      return {
        type: p.oneOf(period.type, ENROLLMENT_PERIOD_TYPES),
        start: date(period.start),
        end: date(period.end),
        isOpen: p.boolean(period.isOpen),
      };
    }),
    addDropDeadline: optionalDate(row.addDropDeadline),
    gradeSubmissionDeadline: optionalDate(row.gradeSubmissionDeadline),
    holidays: p.array(row.holidays).map((item) => {
      const holiday = p.record(item);
      return {
        name: p.string(holiday.name),
        start: date(holiday.start),
        end: optionalDate(holiday.end),
      };
    }),
  };
}
const nullableTerm = (value: unknown) =>
  value === null || value === undefined ? null : parseTermCalendar(value);

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** "2026-08-03" as "August 3, 2026". The date names a day, so no time zone can move it. */
export function formatCalendarDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}
export function formatCalendarRange(start: string, end: string | null): string {
  return end && end !== start
    ? `${formatCalendarDate(start)} to ${formatCalendarDate(end)}`
    : formatCalendarDate(start);
}
export const PERIOD_LABELS: Record<CalendarPeriod, string> = {
  EARLY: "Early enrollment",
  REGULAR: "Regular enrollment",
  LATE: "Late enrollment",
  ADD_DROP: "Add and drop deadline",
  GRADE_SUBMISSION: "Grade submission deadline",
};

const FIELD_LABELS: Record<string, string> = {
  termStart: "Term start",
  termEnd: "Term end",
  finalExamsStart: "Final exams start",
  addDropDeadline: "Add and drop deadline",
  gradeSubmissionDeadline: "Grade submission deadline",
  newEnd: "New end date",
  reason: "Reason",
  period: "Period",
  enrollmentPeriods: "Enrollment periods",
  academicYear: "Academic year",
  semester: "Semester",
};
/** A readable name for an API field path such as `enrollmentPeriods.REGULAR.end`. */
export function calendarFieldLabel(field: string): string {
  const period = /^enrollmentPeriods\.(EARLY|REGULAR|LATE)\.(start|end)$/.exec(field);
  if (period) return `${PERIOD_LABELS[period[1] as EnrollmentPeriodType]} ${period[2]}`;
  const holiday = /^holidays\[(\d+)\]\.(start|end)$/.exec(field);
  if (holiday) return `Holiday ${Number(holiday[1]) + 1} ${holiday[2]}`;
  return FIELD_LABELS[field] ?? field;
}

/**
 * What the API refused, by field. 422 CALENDAR_DATES_OUT_OF_ORDER names both dates in
 * `details.fields`, so both get the same message (AC-ACAD-003.2 to .4). 422 VALIDATION_ERROR
 * names the one field. Anything else returns an empty map and the caller shows the page error.
 */
export function calendarFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {};
  const fields = error.details?.fields;
  if (!Array.isArray(fields)) return {};
  const names = fields.filter((field): field is string => typeof field === "string");
  if (error.code === "CALENDAR_DATES_OUT_OF_ORDER" && names.length === 2) {
    const [first, second] = names as [string, string];
    // The API words an overlap in its own sentence; every other refusal is a plain order rule.
    const own = error.detail && !names.some((name) => error.detail!.includes(name));
    const message = own
      ? error.detail!
      : `${calendarFieldLabel(second)} must not be earlier than ${calendarFieldLabel(first).toLowerCase()}.`;
    return { [first]: message, [second]: message };
  }
  if (names.length === 1)
    return { [names[0]!]: error.detail ?? `${calendarFieldLabel(names[0]!)} is not valid.` };
  return {};
}

export const PERIOD_CLOSED_MESSAGE = "This period has ended and cannot be changed.";

const ADMIN = "/admin/academic-calendar/terms";
export function createAcademicCalendarApi(client: ApiClient) {
  const write = async (method: "POST" | "PUT", path: string, accessToken: string, body: unknown) =>
    parseTermCalendar(await client.request(path, { method, accessToken, body }));
  return {
    /** Any signed-in role: the current and next term. */
    async current(accessToken: string, signal?: AbortSignal): Promise<CurrentCalendar> {
      const body = p.record(
        await client.request("/academic-calendar/terms", {
          method: "GET",
          accessToken,
          signal,
        }),
      );
      return { current: nullableTerm(body.current), next: nullableTerm(body.next) };
    },
    /** Any admin: every term, current first, then newest first. */
    async list(accessToken: string, signal?: AbortSignal): Promise<TermCalendar[]> {
      const body = p.record(await client.request(ADMIN, { method: "GET", accessToken, signal }));
      return p.array(body.items).map(parseTermCalendar);
    },
    /** Registrar only. 409 CALENDAR_TERM_ALREADY_EXISTS when the year and semester are taken. */
    create: (accessToken: string, input: TermCalendarInput) =>
      write("POST", ADMIN, accessToken, input),
    /** Registrar only. 409 CALENDAR_PERIOD_CLOSED when a period that already ended would change. */
    update: (accessToken: string, termId: string, input: TermCalendarInput) =>
      write("PUT", `${ADMIN}/${encodeURIComponent(termId)}`, accessToken, input),
    /** Registrar only. Moves an open period's end; the reason is required. */
    extend: (accessToken: string, termId: string, input: PeriodExtensionInput) =>
      write("POST", `${ADMIN}/${encodeURIComponent(termId)}/extensions`, accessToken, input),
  };
}
export type AcademicCalendarApi = ReturnType<typeof createAcademicCalendarApi>;
