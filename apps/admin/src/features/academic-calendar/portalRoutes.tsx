import { createRoute, redirect, type AnyRootRoute } from "@tanstack/react-router";
import { session } from "../../lib/auth";
import { AcademicCalendarPage } from "./AcademicCalendarPage";

export default function academicCalendarRoutes(root: AnyRootRoute) {
  return [
    createRoute({
      getParentRoute: () => root,
      path: "/academic-calendar",
      beforeLoad: () => {
        if (!session.isSignedIn()) throw redirect({ to: "/" });
      },
      component: AcademicCalendarPage,
    }),
  ];
}
