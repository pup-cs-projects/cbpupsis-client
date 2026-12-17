import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { NewGradeAppeal } from "@cbpupsis/shared/forms/grade-appeals";

import { gradeAppealsApi as api, session } from "../../lib/auth";

/** The grade appeal calls, through the portal's session. */
export const gradeAppealDataSource = {
  get: (appealId: string, signal?: AbortSignal) =>
    session.authorized((token) => api.get(token, appealId, signal)),
  file: (input: NewGradeAppeal) => session.authorized((token) => api.file(token, input)),
};

export const gradeAppealKeys = {
  all: ["grade-appeals"] as const,
  one: (appealId: string) => [...gradeAppealKeys.all, appealId] as const,
};

// Each call goes through gradeAppealDataSource's property at call time, so a test can stand in.

/** GET /student/grade-appeals/{appealId}: one of the student's own appeals. */
export function useGradeAppeal(appealId: string | undefined) {
  return useQuery({
    queryKey: gradeAppealKeys.one(appealId ?? ""),
    queryFn: ({ signal }) => gradeAppealDataSource.get(appealId!, signal),
    enabled: !!appealId,
  });
}

/** POST /student/grade-appeals (multipart). */
export function useFileGradeAppeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewGradeAppeal) => gradeAppealDataSource.file(input),
    onSuccess: (appeal) => client.setQueryData(gradeAppealKeys.one(appeal.appealId), appeal),
  });
}

export interface GradeAppealSearch {
  sectionId?: string;
  course?: string;
  mark?: string;
  appealId?: string;
}

/** The route's search: only non-empty strings survive. */
export function parseGradeAppealSearch(search: Record<string, unknown>): GradeAppealSearch {
  const pick = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : undefined;
  const result: GradeAppealSearch = {};
  for (const key of ["sectionId", "course", "mark", "appealId"] as const) {
    const value = pick(search[key]);
    if (value) result[key] = value;
  }
  return result;
}
