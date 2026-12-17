import { expect, it, vi } from "vitest";
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import {
  calendarFieldErrors,
  createAcademicCalendarApi,
  formatCalendarRange,
  parseTermCalendar,
} from "./academicCalendar";

const term = {
  termId: "t1",
  academicYear: "2026-2027",
  semester: "FIRST",
  isCurrent: true,
  termStart: "2026-08-03",
  termEnd: "2026-12-18",
  finalExamsStart: null,
  enrollmentPeriods: [{ type: "REGULAR", start: "2026-07-01", end: "2026-07-31", isOpen: false }],
  addDropDeadline: null,
  gradeSubmissionDeadline: null,
  holidays: [{ name: "Bonifacio Day", start: "2026-11-30", end: null }],
};
const http = () =>
  ({ request: vi.fn() }) as unknown as ApiClient & { request: ReturnType<typeof vi.fn> };

it("AC-ACAD-003.9: reads the current and next term, either of which can be null", async () => {
  const client = http();
  client.request.mockResolvedValue({ current: term, next: null });
  const result = await createAcademicCalendarApi(client).current("token");
  expect(result.next).toBeNull();
  expect(result.current?.holidays[0]?.end).toBeNull();
  expect(client.request.mock.calls[0]?.[0]).toBe("/academic-calendar/terms");
});

it("AC-ACAD-003.1: rejects a date that is not a Philippine calendar date", () => {
  expect(() => parseTermCalendar({ ...term, termStart: "2026-08-03T00:00:00Z" })).toThrow();
});

it("AC-ACAD-003.6: posts an extension to the term's extensions route", async () => {
  const client = http();
  client.request.mockResolvedValue(term);
  await createAcademicCalendarApi(client).extend("token", "t/1", {
    period: "REGULAR",
    newEnd: "2026-08-07",
    reason: "Typhoon",
  });
  expect(client.request.mock.calls[0]?.[0]).toBe("/admin/academic-calendar/terms/t%2F1/extensions");
  expect(client.request.mock.calls[0]?.[1]).toMatchObject({ method: "POST" });
});

it("AC-ACAD-003.2: names both fields of a CALENDAR_DATES_OUT_OF_ORDER refusal", () => {
  const error = new ApiError(422, "CALENDAR_DATES_OUT_OF_ORDER", {
    detail: "termEnd must come after termStart.",
    details: { fields: ["termStart", "termEnd"] },
  });
  const fields = calendarFieldErrors(error);
  expect(Object.keys(fields)).toEqual(["termStart", "termEnd"]);
  expect(fields.termEnd).toBe("Term end must not be earlier than term start.");
  expect(calendarFieldErrors(new ApiError(409, "CALENDAR_PERIOD_CLOSED"))).toEqual({});
});

it("AC-ACAD-003.9: formats a range without moving the day", () => {
  expect(formatCalendarRange("2026-12-24", "2027-01-02")).toBe(
    "December 24, 2026 to January 2, 2027",
  );
  expect(formatCalendarRange("2026-11-30", null)).toBe("November 30, 2026");
});
