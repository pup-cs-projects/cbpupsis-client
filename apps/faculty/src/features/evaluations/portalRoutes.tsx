import { createRoute, redirect, type AnyRootRoute } from "@tanstack/react-router";
import { session } from "../../lib/auth";
import { EvaluationResultsPage } from "./EvaluationResultsPage";

export default function evaluationRoutes(root: AnyRootRoute) {
  const results = createRoute({
    getParentRoute: () => root,
    path: "/sections/$sectionId/evaluation-results",
    beforeLoad: () => {
      if (!session.isSignedIn()) throw redirect({ to: "/" });
    },
    component: () => <EvaluationResultsPage sectionId={results.useParams().sectionId} />,
  });
  return [results];
}
