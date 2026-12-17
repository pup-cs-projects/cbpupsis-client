import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { NewStandingAppeal } from "@cbpupsis/shared/standing";

import { session, standingApi as api } from "../../lib/auth";

/** The standing calls, through the portal's session. */
export const standingDataSource = {
  standing: (signal?: AbortSignal) => session.authorized((token) => api.standing(token, signal)),
  appeals: (signal?: AbortSignal) => session.authorized((token) => api.appeals(token, signal)),
  appeal: (input: NewStandingAppeal) => session.authorized((token) => api.appeal(token, input)),
};

export const standingKeys = {
  all: ["standing"] as const,
  standing: () => [...standingKeys.all, "current"] as const,
  appeals: () => [...standingKeys.all, "appeals"] as const,
};

// Each call goes through standingDataSource's property at call time, so a test can stand in.

/** GET /student/standing: the stored tier, its unit reduction, and the deficiency. */
export function useStanding() {
  return useQuery({
    queryKey: standingKeys.standing(),
    queryFn: ({ signal }) => standingDataSource.standing(signal),
  });
}

/** GET /student/standing-appeals: the student's own appeals, newest first. */
export function useStandingAppeals() {
  return useQuery({
    queryKey: standingKeys.appeals(),
    queryFn: ({ signal }) => standingDataSource.appeals(signal),
  });
}

/** POST /student/standing-appeals, then the appeal list reloads to show its state. */
export function useFileStandingAppeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewStandingAppeal) => standingDataSource.appeal(input),
    onSuccess: () => client.invalidateQueries({ queryKey: standingKeys.appeals() }),
  });
}
