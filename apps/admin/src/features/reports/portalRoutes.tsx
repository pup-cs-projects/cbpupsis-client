import { createRoute, redirect, type AnyRootRoute } from "@tanstack/react-router";
import { session } from "../../lib/auth";
import { ReportsPage } from "./ReportsPage";

export default function reportRoutes(root: AnyRootRoute) {
  return [
    createRoute({
      getParentRoute: () => root,
      path: "/reports",
      // `?tab=` picks the report tab; the page ignores an unknown value.
      validateSearch: (search: Record<string, unknown>): { tab?: string } =>
        typeof search.tab === "string" ? { tab: search.tab } : {},
      beforeLoad: () => {
        if (!session.isSignedIn()) throw redirect({ to: "/" });
      },
      component: ReportsPage,
    }),
  ];
}
