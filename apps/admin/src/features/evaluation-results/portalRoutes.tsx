import { createRoute, redirect, type AnyRootRoute } from "@tanstack/react-router";
import { session } from "../../lib/auth";
import { EvaluationResultsPage } from "./EvaluationResultsPage";

export default function evaluationResultRoutes(root: AnyRootRoute) {
  return [
    createRoute({
      getParentRoute: () => root,
      path: "/evaluation-results",
      beforeLoad: () => {
        if (!session.isSignedIn()) throw redirect({ to: "/" });
      },
      component: () => <EvaluationResultsPage />,
    }),
  ];
}
