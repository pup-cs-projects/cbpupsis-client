import { facultyDashboardApi, session } from "../../lib/auth";
import type { FacultyDashboardData } from "./types";

export const dashboardApi = {
  overview: (termId?: string, signal?: AbortSignal): Promise<FacultyDashboardData> =>
    session.authorized((token) => facultyDashboardApi.overview(token, termId, signal)),
  terms: (signal?: AbortSignal) =>
    session.authorized((token) => facultyDashboardApi.termOptions(token, signal)),
};
