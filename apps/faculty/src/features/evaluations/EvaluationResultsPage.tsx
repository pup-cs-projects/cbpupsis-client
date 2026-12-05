import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import { NotFoundPage } from "@cbpupsis/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { facultyEvaluationResultsApi, session } from "../../lib/auth";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { gradeButton, gradeCard } from "../grades/gradeStyles";
import { useMe } from "../sign-in/useFacultyAuth";
import { EvaluationResultView } from "./EvaluationResultView";

/** US-FORM-001: the anonymous evaluation results of one of the faculty member's sections. */
export function EvaluationResultsPage({ sectionId }: { sectionId: string }) {
  const me = useMe();
  const query = useQuery({
    queryKey: ["faculty-evaluation-results", me.data?.id, sectionId],
    queryFn: ({ signal }) =>
      session.authorized((token) => facultyEvaluationResultsApi.section(token, sectionId, signal)),
    enabled: me.isSuccess,
    retry: false,
  });
  const error = me.error ?? query.error;
  // Not the caller's section: the API answers 404, and so does the page.
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  const data = query.data;
  const title = data
    ? [data.courseCode, data.sectionName].filter(Boolean).join(" · ")
    : null;

  return (
    <DashboardLayout>
      <div className="space-y-6 px-4 py-8 sm:px-8">
        <header>
          <Link className="text-brand-muted text-sm underline" to="/sections">
            Assigned sections
          </Link>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold break-words">
            {["Evaluation results", title].filter(Boolean).join(" · ")}
          </h1>
          {data?.courseTitle && <p className="text-brand-ink mt-1 text-sm">{data.courseTitle}</p>}
          <p className="text-brand-muted mt-2 text-sm">
            What your students said this term. You see totals and comments only, never who wrote
            them.
          </p>
        </header>
        {error ? (
          <div className={gradeCard} role="alert">
            <p>{errorMessage(error)}</p>
            <button
              type="button"
              className={gradeButton + " mt-3"}
              onClick={() => void (me.isError ? me.refetch() : query.refetch())}
            >
              Retry
            </button>
          </div>
        ) : !data ? (
          <p role="status">Loading evaluation results…</p>
        ) : data.responseCount === 0 ? (
          <p role="status" className={gradeCard}>
            No students have evaluated this section yet.
          </p>
        ) : (
          <EvaluationResultView result={data} />
        )}
      </div>
    </DashboardLayout>
  );
}
