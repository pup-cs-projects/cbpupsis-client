import { createAdminGradeAppealsApi } from "@cbpupsis/shared/forms/grade-appeals";
import type { GradeAppealReviewSource } from "@cbpupsis/ui/grade-appeals";
import { apiClient, session } from "../../lib/auth";

const api = createAdminGradeAppealsApi(apiClient);

/** GET and PATCH /admin/grade-appeals, through the portal's session (US-FORM-002). */
export const adminGradeAppealSource: GradeAppealReviewSource = {
  list: (query, signal) => session.authorized((token) => api.list(token, query, signal)),
  decide: (appealId, input) => session.authorized((token) => api.decide(token, appealId, input)),
};
