import type { ApiClient } from "../api/client";
import * as p from "../api/parse";

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}
export interface FacultySection {
  id: string;
  sectionName: string;
  capacity: number;
  status: string;
}
export interface SectionMeeting {
  /** Monday is 0, Sunday is 6. */
  day: number;
  /** 24-hour "HH:MM" in Philippine time. */
  start: string;
  end: string;
  room: string | null;
}
/** One row of the faculty home page list (US-FAC-006). */
export interface FacultyListedSection extends FacultySection {
  courseCode: string;
  courseTitle: string;
  termId: string;
  meetings: SectionMeeting[];
  enrolledCount: number;
}
export interface FacultyTermOption {
  id: string;
  label: string;
  current: boolean;
}
export const ENROLLMENT_STATUSES = ["ENROLLED", "DROPPED", "WITHDRAWN"] as const;
export const GRADE_STATUSES = ["PENDING", "DRAFT", "SUBMITTED", "INC"] as const;
export interface RosterFilters {
  enrollmentStatus?: (typeof ENROLLMENT_STATUSES)[number];
  gradeStatus?: (typeof GRADE_STATUSES)[number];
}
export interface RosterEntry {
  studentId: string;
  studentNumber: string;
  name: string;
  email: string;
  enrollmentStatus: string;
  gradeStatus: string;
  addDropStatus: string;
}
export interface FacultyRoster extends FacultySection {
  roster: RosterEntry[];
  total: number;
  limit: number;
  offset: number;
}
export interface TeachingStudent {
  name: string;
  studentNumber: string;
  email: string;
  program: string;
  yearLevel: number;
}

export function parsePage<T>(body: unknown, item: (value: unknown) => T): Page<T> {
  const data = p.record(body);
  return {
    items: p.array(data.items).map(item),
    total: p.nonNegativeInteger(data.total),
    limit: p.positiveNumber(data.limit),
    offset: p.nonNegativeInteger(data.offset),
  };
}
export function parseSection(value: unknown): FacultySection {
  const row = p.record(value);
  return {
    id: p.string(row.id),
    // The list now sends sectionName; the roster still sends the deprecated section_name.
    sectionName: p.string(row.sectionName ?? row.section_name),
    capacity: p.nonNegativeInteger(row.capacity),
    status: p.string(row.status),
  };
}
const clock = (value: unknown) => {
  const text = p.string(value);
  return /^\d{2}:\d{2}(:\d{2})?$/.test(text) ? text.slice(0, 5) : p.invalid();
};
export function parseListedSection(value: unknown): FacultyListedSection {
  const row = p.record(value);
  return {
    ...parseSection(row),
    courseCode: p.string(row.courseCode),
    courseTitle: p.string(row.courseTitle),
    termId: p.string(row.termId),
    meetings: p.array(row.meetings).map((item) => {
      const meeting = p.record(item);
      const day = p.nonNegativeInteger(meeting.day);
      if (day > 6) p.invalid();
      return {
        day,
        start: clock(meeting.start),
        end: clock(meeting.end),
        room: meeting.room === null || meeting.room === undefined ? null : p.string(meeting.room),
      };
    }),
    enrolledCount: p.nonNegativeInteger(row.enrolledCount),
  };
}
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function twelveHour(time: string) {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/** "Mon 7:30 AM to 9:00 AM" */
export function formatMeetingTime(meeting: SectionMeeting): string {
  return `${DAYS[meeting.day]} ${twelveHour(meeting.start)} to ${twelveHour(meeting.end)}`;
}
function query(filters: RosterFilters, paging?: { limit: number; offset: number }) {
  const params = new URLSearchParams();
  if (filters.enrollmentStatus) params.set("enrollmentStatus", filters.enrollmentStatus);
  if (filters.gradeStatus) params.set("gradeStatus", filters.gradeStatus);
  if (paging) {
    params.set("limit", String(paging.limit));
    params.set("offset", String(paging.offset));
  }
  return params.size ? `?${params}` : "";
}
const root = "/faculty/sections";
const rosterPath = (id: string) => `${root}/${encodeURIComponent(id)}/roster`;
export function createFacultySectionsApi(client: ApiClient) {
  return {
    /** Sections assigned to you; without a termId the API uses the current term. */
    async sections(token: string, offset = 0, signal?: AbortSignal, termId?: string) {
      const params = new URLSearchParams({ limit: "20", offset: String(offset) });
      if (termId) params.set("termId", termId);
      return parsePage(
        await client.request(`${root}?${params}`, {
          method: "GET",
          accessToken: token,
          signal,
        }),
        parseListedSection,
      );
    },
    /** The current and next term, for the home page term picker. */
    async termOptions(token: string, signal?: AbortSignal): Promise<FacultyTermOption[]> {
      const body = p.record(
        await client.request("/academic-calendar/terms", {
          method: "GET",
          accessToken: token,
          signal,
        }),
      );
      return (["current", "next"] as const).flatMap((key) => {
        if (body[key] === null || body[key] === undefined) return [];
        const term = p.record(body[key]);
        return [
          {
            id: p.string(term.termId),
            label: `${p.string(term.academicYear)} ${p.string(term.semester)}`,
            current: key === "current",
          },
        ];
      });
    },
    async roster(
      token: string,
      id: string,
      filters: RosterFilters,
      offset = 0,
      signal?: AbortSignal,
    ): Promise<FacultyRoster> {
      const data = p.record(
        await client.request(rosterPath(id) + query(filters, { limit: 20, offset }), {
          method: "GET",
          accessToken: token,
          signal,
        }),
      );
      return {
        ...parseSection(data),
        total: p.nonNegativeInteger(data.total),
        limit: p.positiveNumber(data.limit),
        offset: p.nonNegativeInteger(data.offset),
        roster: p.array(data.roster).map((value) => {
          const row = p.record(value);
          return {
            studentId: p.string(row.user_id),
            studentNumber: p.string(row.studentNumber),
            name: p.string(row.name),
            email: p.string(row.email),
            enrollmentStatus: p.oneOf(row.enrollmentStatus, ENROLLMENT_STATUSES),
            gradeStatus: p.oneOf(row.gradeStatus, GRADE_STATUSES),
            addDropStatus: p.oneOf(row.addDropStatus, [
              "NONE",
              "PENDING_ADD",
              "PENDING_DROP",
              "APPROVED_ADD",
              "APPROVED_DROP",
            ]),
          };
        }),
      };
    },
    exportCsv(token: string, id: string, filters: RosterFilters) {
      return client.requestBlob(rosterPath(id) + "/export" + query(filters), {
        method: "GET",
        accessToken: token,
      });
    },
    async student(
      token: string,
      id: string,
      studentId: string,
      signal?: AbortSignal,
    ): Promise<TeachingStudent> {
      const row = p.record(
        await client.request(`${rosterPath(id)}/${encodeURIComponent(studentId)}`, {
          method: "GET",
          accessToken: token,
          signal,
        }),
      );
      return {
        name: p.string(row.name),
        studentNumber: p.string(row.studentNumber),
        email: p.string(row.email),
        program: p.string(row.program),
        yearLevel: p.nonNegativeInteger(row.yearLevel),
      };
    },
  };
}
export type FacultySectionsApi = ReturnType<typeof createFacultySectionsApi>;
