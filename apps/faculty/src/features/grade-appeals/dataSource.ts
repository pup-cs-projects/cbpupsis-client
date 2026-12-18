import { createFacultyGradeAppealsApi } from "@cbpupsis/shared/forms/grade-appeals";
import type { GradeAppealReviewSource } from "@cbpupsis/ui/grade-appeals";
import { apiClient, session } from "../../lib/auth";

const api = createFacultyGradeAppealsApi(apiClient);

/** GET and PATCH /faculty/grade-appeals, through the portal's session (US-FORM-002). */
export const facultyGradeAppealSource: GradeAppealReviewSource = {
  list: (query, signal) => session.authorized((token) => api.list(token, query, signal)),
  decide: (appealId, input) => session.authorized((token) => api.decide(token, appealId, input)),
};
