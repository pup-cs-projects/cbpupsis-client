import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { PetitionQuery } from "@cbpupsis/shared/forms/petitions";

import { petitionsApi as api, session } from "../../lib/auth";

/** The petitions call, through the portal's session. */
export const petitionsDataSource = {
  list: (query: PetitionQuery, signal?: AbortSignal) =>
    session.authorized((token) => api.list(token, query, signal)),
};

export const petitionKeys = {
  all: ["petitions"] as const,
  list: (query: PetitionQuery) => [...petitionKeys.all, "list", query] as const,
};

// Each call goes through petitionsDataSource's property at call time, so a test can stand in.

/** GET /student/petitions with the chosen filters and page. */
export function usePetitions(query: PetitionQuery) {
  return useQuery({
    queryKey: petitionKeys.list(query),
    queryFn: ({ signal }) => petitionsDataSource.list(query, signal),
    placeholderData: keepPreviousData,
  });
}
