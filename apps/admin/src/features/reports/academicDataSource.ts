import { createAdminCatalogApi } from "@cbpupsis/shared/catalog";
import type { Session } from "@cbpupsis/shared/auth";
import {
  createAdminReportsApi,
  type AcademicExportFormat,
  type AdminReportsApi,
  type GradeDistributionFilters,
  type RetentionReportFilters,
  type StandingReportFilters,
} from "@cbpupsis/shared/reports";
import { apiClient, session } from "../../lib/auth";
import { reportsDataSource, type ReportsDataSource } from "./dataSource";

export interface CourseOption {
  id: string;
  label: string;
}

/** The API caps the catalog page at 200 courses; a course past that is typed in by its id. */
const COURSE_LIMIT = 200;

/** What the Academic tab needs, so tests can hand it a fake without touching HTTP. */
export function createAcademicReportsSource(
  reports: AdminReportsApi,
  catalog: Pick<ReturnType<typeof createAdminCatalogApi>, "listCourses">,
  terms: Pick<ReportsDataSource, "terms">,
  auth: Pick<Session, "authorized">,
) {
  return {
    terms: terms.terms,
    courses: async (signal?: AbortSignal): Promise<CourseOption[]> => {
      const page = await auth.authorized((token) =>
        catalog.listCourses(token, { search: "", limit: COURSE_LIMIT, offset: 0 }, signal),
      );
      return page.items
        .map((course) => ({ id: course.id, label: `${course.courseCode}: ${course.title}` }))
        .sort((a, b) => a.label.localeCompare(b.label));
    },
    gradeDistribution: (filters: GradeDistributionFilters, signal?: AbortSignal) =>
      auth.authorized((token) => reports.gradeDistribution(token, filters, signal)),
    exportGradeDistribution: (filters: GradeDistributionFilters, format: AcademicExportFormat) =>
      auth.authorized((token) => reports.exportGradeDistribution(token, filters, format)),
    standing: (filters: StandingReportFilters, signal?: AbortSignal) =>
      auth.authorized((token) => reports.standing(token, filters, signal)),
    exportStanding: (filters: StandingReportFilters, format: AcademicExportFormat) =>
      auth.authorized((token) => reports.exportStanding(token, filters, format)),
    retention: (filters: RetentionReportFilters, signal?: AbortSignal) =>
      auth.authorized((token) => reports.retention(token, filters, signal)),
    exportRetention: (filters: RetentionReportFilters, format: AcademicExportFormat) =>
      auth.authorized((token) => reports.exportRetention(token, filters, format)),
  };
}

export type AcademicReportsSource = ReturnType<typeof createAcademicReportsSource>;

export const academicReportsSource = createAcademicReportsSource(
  createAdminReportsApi(apiClient),
  createAdminCatalogApi(apiClient),
  reportsDataSource,
  session,
);
