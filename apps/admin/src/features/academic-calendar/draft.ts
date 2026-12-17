import type {
  CalendarPeriod,
  TermCalendar,
  TermCalendarInput,
  EnrollmentPeriodType,
} from "@cbpupsis/shared/calendar";

export interface Span {
  start: string;
  end: string;
}
export interface Draft {
  academicYear: string;
  semester: string;
  isCurrent: boolean;
  termStart: string;
  termEnd: string;
  finalExamsStart: string;
  periods: Record<EnrollmentPeriodType, Span>;
  addDropDeadline: string;
  gradeSubmissionDeadline: string;
  holidays: { name: string; start: string; end: string }[];
}

const empty: Span = { start: "", end: "" };
export const emptyDraft = (): Draft => ({
  academicYear: "",
  semester: "FIRST",
  isCurrent: false,
  termStart: "",
  termEnd: "",
  finalExamsStart: "",
  periods: { EARLY: { ...empty }, REGULAR: { ...empty }, LATE: { ...empty } },
  addDropDeadline: "",
  gradeSubmissionDeadline: "",
  holidays: [],
});

export function draftFrom(term: TermCalendar): Draft {
  const draft = emptyDraft();
  for (const period of term.enrollmentPeriods)
    draft.periods[period.type] = { start: period.start, end: period.end };
  return {
    ...draft,
    academicYear: term.academicYear,
    semester: term.semester,
    isCurrent: term.isCurrent,
    termStart: term.termStart,
    termEnd: term.termEnd,
    finalExamsStart: term.finalExamsStart ?? "",
    addDropDeadline: term.addDropDeadline ?? "",
    gradeSubmissionDeadline: term.gradeSubmissionDeadline ?? "",
    holidays: term.holidays.map((h) => ({ name: h.name, start: h.start, end: h.end ?? "" })),
  };
}

const ENTER_DATE = "Enter a date.";
const required = (value: string, message = ENTER_DATE) => (value.trim() ? undefined : message);

/** What can be checked before sending. Date order is the API's call (422 names both dates). */
export function draftErrors(draft: Draft): Record<string, string> {
  const errors: Record<string, string | undefined> = {
    academicYear: required(draft.academicYear, "Enter the academic year."),
    semester: required(draft.semester, "Choose the semester."),
    termStart: required(draft.termStart),
    termEnd: required(draft.termEnd),
    finalExamsStart: required(draft.finalExamsStart),
    addDropDeadline: required(draft.addDropDeadline),
    gradeSubmissionDeadline: required(draft.gradeSubmissionDeadline),
    "enrollmentPeriods.REGULAR.start": required(draft.periods.REGULAR.start),
    "enrollmentPeriods.REGULAR.end": required(draft.periods.REGULAR.end),
  };
  for (const type of ["EARLY", "LATE"] as const) {
    const { start, end } = draft.periods[type];
    // Early and late enrollment are optional, but a half-filled one is a mistake.
    if (start || end) {
      errors[`enrollmentPeriods.${type}.start`] = required(start);
      errors[`enrollmentPeriods.${type}.end`] = required(end);
    }
  }
  draft.holidays.forEach((holiday, index) => {
    errors[`holidays[${index}].name`] = required(holiday.name, "Enter the holiday name.");
    errors[`holidays[${index}].start`] = required(holiday.start);
  });
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as Record<string, string>;
}

export function inputFrom(draft: Draft): TermCalendarInput {
  return {
    academicYear: draft.academicYear.trim(),
    semester: draft.semester,
    isCurrent: draft.isCurrent,
    termStart: draft.termStart,
    termEnd: draft.termEnd,
    finalExamsStart: draft.finalExamsStart,
    enrollmentPeriods: (["EARLY", "REGULAR", "LATE"] as const)
      .filter((type) => draft.periods[type].start && draft.periods[type].end)
      .map((type) => ({ type, ...draft.periods[type] })),
    addDropDeadline: draft.addDropDeadline,
    gradeSubmissionDeadline: draft.gradeSubmissionDeadline,
    holidays: draft.holidays.map((h) => ({
      name: h.name.trim(),
      start: h.start,
      end: h.end || null,
    })),
  };
}

/** The extendable periods of a term, each with its current end date. Closed ones are left out. */
export function openPeriods(
  term: TermCalendar,
  today: string,
): { period: CalendarPeriod; end: string }[] {
  const found: { period: CalendarPeriod; end: string }[] = term.enrollmentPeriods
    .filter((period) => period.isOpen)
    .map((period) => ({ period: period.type, end: period.end }));
  if (term.addDropDeadline && term.addDropDeadline >= today)
    found.push({ period: "ADD_DROP", end: term.addDropDeadline });
  if (term.gradeSubmissionDeadline && term.gradeSubmissionDeadline >= today)
    found.push({ period: "GRADE_SUBMISSION", end: term.gradeSubmissionDeadline });
  return found;
}

/** Today's Philippine date, as the API counts it. */
export function manilaToday(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}
