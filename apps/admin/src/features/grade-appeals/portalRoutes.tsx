import { createRoute, redirect, type AnyRootRoute } from "@tanstack/react-router";
import { session } from "../../lib/auth";
import { AdminGradeAppealsPage } from "./AdminGradeAppealsPage";

export default function gradeAppealRoutes(root: AnyRootRoute) {
  return [
    createRoute({
      getParentRoute: () => root,
      path: "/grade-appeals",
      beforeLoad: () => {
        if (!session.isSignedIn()) throw redirect({ to: "/" });
      },
      component: () => <AdminGradeAppealsPage />,
    }),
  ];
}
