import type { AccountConfig } from "@cbpupsis/account";
import { createStudentAccountApi, createStudentPaymentsApi } from "@cbpupsis/shared/account";
import { createApiClient } from "@cbpupsis/shared/api";
import { createAcademicCalendarApi } from "@cbpupsis/shared/calendar";
import {
  createPasswordApi,
  createSession,
  createStudentAuthApi,
  keepSessionAlive,
} from "@cbpupsis/shared/auth";
import { createNotificationsApi, createStudentDashboardApi } from "@cbpupsis/shared/dashboard";
import {
  createStudentAddDropApi,
  createStudentCertificateApi,
  createStudentEnrollmentApi,
  createStudentWaiverApi,
} from "@cbpupsis/shared/enrollment";
import { createStudentEvaluationsApi } from "@cbpupsis/shared/evaluations/student";
import { createStudentGradeAppealsApi } from "@cbpupsis/shared/forms/grade-appeals";
import { createStudentPetitionsApi } from "@cbpupsis/shared/forms/petitions";
import { createStudentRecordsRequestsApi } from "@cbpupsis/shared/forms/records-requests";
import { createStudentGradesApi } from "@cbpupsis/shared/grades";
import { createStudentProfileApi } from "@cbpupsis/shared/profile";
import { createStudentScheduleApi } from "@cbpupsis/shared/schedule";
import { createStudentStandingApi } from "@cbpupsis/shared/standing";
import { createStudentShiftRequestsApi } from "@cbpupsis/shared/forms/shift-requests";

import { readStudentApiConfig } from "./apiConfig";

const apiConfig = readStudentApiConfig({ VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL });
const apiClient = createApiClient(apiConfig.baseUrl);

export const authApi = createStudentAuthApi(apiClient);

/** Password reset and change: the same /auth endpoints for every role. */
export const passwordApi = createPasswordApi(apiClient);

/** The student's landing dashboard in one call (US-101). */
export const studentDashboardApi = createStudentDashboardApi(apiClient);

/** The student's grades and transcript (US-STU-004). */
export const gradesApi = createStudentGradesApi(apiClient);

/** The student's enrollment eligibility, available sections, and submission (US-ENRL-001). */
export const enrollmentApi = createStudentEnrollmentApi(apiClient);

/** The student's prerequisite waiver requests (US-ENRL-002). */
export const studentWaiverApi = createStudentWaiverApi(apiClient);

/** The student's Certificate of Registration: read the issued one, or issue it (issue #43). */
export const certificateApi = createStudentCertificateApi(apiClient);

/** The student's own profile, picture, and emergency contacts (US-STU-002). */
export const profileApi = createStudentProfileApi(apiClient);

/** The student's course schedule and its PDF and .ics exports (US-STU-003). */
export const scheduleApi = createStudentScheduleApi(apiClient);

/** The student's academic standing and their standing appeals (US-ACAD-001). */
export const standingApi = createStudentStandingApi(apiClient);

/** The student's requests to shift to a program in another college (US-FORM-004). */
export const shiftRequestsApi = createStudentShiftRequestsApi(apiClient);

/** The current and next term's dates, periods, and holidays (US-ACAD-003). */
export const calendarApi = createAcademicCalendarApi(apiClient);

/** The student's add and drop requests and the sections they may add (US-ENRL-004). */
export const addDropApi = createStudentAddDropApi(apiClient);

/** The student's billing statement and payment history (US-FIN-001). */
export const studentAccountApi = createStudentAccountApi(apiClient);

/** Paying the balance online: the payable account, the payment, its status, its receipt (US-FIN-002). */
export const studentPaymentsApi = createStudentPaymentsApi(apiClient);

/** The student's anonymous faculty evaluations, one per enrolled section (US-FORM-001). */
export const evaluationsApi = createStudentEvaluationsApi(apiClient);

/** The student's grade appeals: file one with evidence, and follow it (US-FORM-002). */
export const gradeAppealsApi = createStudentGradeAppealsApi(apiClient);

/** Every request and petition the student filed, with its status (US-FORM-003). */
export const petitionsApi = createStudentPetitionsApi(apiClient);

/** The student's transcript and honorable dismissal requests (US-FORM-005). */
export const recordsRequestsApi = createStudentRecordsRequestsApi(apiClient);

/** This app's one session. Tokens stay in memory; a reload restores it from the refresh cookie. */
export const session = createSession(authApi);

/** What the shared account flows need from this portal. */
export const account: AccountConfig = {
  portalName: "Student Portal",
  session,
  passwordApi,
  keepAlive: () => keepSessionAlive(session, authApi),
};

/** The header bell: the caller's own notifications. */
export const notificationsApi = createNotificationsApi(apiClient);
export const loadNotifications = (signal: AbortSignal) =>
  session.authorized((token) => notificationsApi.list(token, signal));
export const markAllNotificationsRead = () =>
  session.authorized((token) => notificationsApi.markAllRead(token));
