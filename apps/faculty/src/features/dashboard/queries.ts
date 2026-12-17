import { useQuery, useQueryClient } from "@tanstack/react-query";

import { profileApi, session } from "../../lib/auth";
import { rememberCourseLabel } from "../sections/courseLabels";
import { dashboardApi } from "./api";
import { useMe } from "../sign-in/useFacultyAuth";

export const dashboardKeys = {
  all: ["faculty-dashboard"] as const,
  profile: () => [...dashboardKeys.all, "profile"] as const,
  overview: (termId?: string) => [...dashboardKeys.all, "overview", termId ?? "current"] as const,
  terms: () => [...dashboardKeys.all, "terms"] as const,
};

export function useDashboard(termId?: string) {
  const me = useMe();
  const client = useQueryClient();
  const ownerId = me.data?.id;
  return useQuery({
    queryKey: [...dashboardKeys.overview(termId), ownerId],
    queryFn: async ({ signal }) => {
      const overview = await dashboardApi.overview(termId, signal);
      // The overview already read every grade sheet; let section cards reuse the course labels.
      for (const section of overview.sections)
        rememberCourseLabel(client, ownerId, section.id, section.courseCode, section.courseTitle);
      return overview;
    },
    enabled: me.isSuccess,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useProfile(enabled: boolean) {
  const me = useMe();
  return useQuery({
    queryKey: [...dashboardKeys.profile(), me.data?.id],
    queryFn: () => session.authorized(profileApi.me),
    enabled,
    retry: false,
  });
}

/** Terms the picker offers. A failed read only hides the picker: the list still shows the current term. */
export function useTermOptions() {
  const me = useMe();
  return useQuery({
    queryKey: [...dashboardKeys.terms(), me.data?.id],
    queryFn: ({ signal }) => dashboardApi.terms(signal),
    enabled: me.isSuccess,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
