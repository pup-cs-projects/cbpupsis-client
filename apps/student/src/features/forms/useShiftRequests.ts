import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { NewShiftRequest } from "@cbpupsis/shared/forms/shift-requests";

import { session, shiftRequestsApi as api } from "../../lib/auth";

/** The shift request calls, through the portal's session. */
export const shiftRequestsDataSource = {
  list: (signal?: AbortSignal) => session.authorized((token) => api.list(token, signal)),
  programs: (signal?: AbortSignal) => session.authorized((token) => api.programs(token, signal)),
  file: (input: NewShiftRequest) => session.authorized((token) => api.file(token, input)),
};

export const shiftRequestKeys = {
  all: ["shift-requests"] as const,
  list: () => [...shiftRequestKeys.all, "list"] as const,
  programs: () => [...shiftRequestKeys.all, "programs"] as const,
};

// Each call goes through shiftRequestsDataSource's property at call time, so a test can stand in.

/** GET /student/shift-requests: the student's own requests. */
export function useShiftRequests() {
  return useQuery({
    queryKey: shiftRequestKeys.list(),
    queryFn: ({ signal }) => shiftRequestsDataSource.list(signal),
  });
}

/** GET /student/shift-requests/programs: the programs the student may shift to. */
export function useShiftTargetPrograms() {
  return useQuery({
    queryKey: shiftRequestKeys.programs(),
    queryFn: ({ signal }) => shiftRequestsDataSource.programs(signal),
  });
}

/** POST /student/shift-requests, then the list reloads to show the new request's state. */
export function useFileShiftRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewShiftRequest) => shiftRequestsDataSource.file(input),
    onSuccess: () => client.invalidateQueries({ queryKey: shiftRequestKeys.list() }),
  });
}
