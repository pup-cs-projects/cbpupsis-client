import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  RATING_VALUES,
  type SectionEvaluationResult,
} from "@cbpupsis/shared/evaluations/results";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import { canReadEvaluationResults, evaluationResultKeys, evaluationScopeLabel } from "./access";
import { evaluationResultsDataSource, type EvaluationResultsDataSource } from "./dataSource";

const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";

const PAGE_SIZE = 20;
const NOT_AVAILABLE = "This page is not available to your role.";
const TOO_FEW = "Too few responses to show.";

/** The words for each point of the five-point scale, as the student form shows them. */
const SCALE_WORDS: Record<string, string> = {
  "1": "Poor",
  "2": "Fair",
  "3": "Satisfactory",
  "4": "Very satisfactory",
  "5": "Outstanding",
};

const averageFormat = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function responses(count: number) {
  return `${count} ${count === 1 ? "response" : "responses"}`;
}

function isForbidden(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 403 || error.code === "AUTH_INSUFFICIENT_ROLE")
  );
}

function sectionTitle(result: SectionEvaluationResult) {
  return [result.courseCode, result.sectionName].filter(Boolean).join(" · ");
}

/**
 * US-FORM-001: the shared admin page of anonymous evaluation results. Chairs see their
 * department and Deans their college; the API scopes the list, and the page shows what it
 * returns without filtering by role. No student name or id is ever shown.
 */
export function EvaluationResultsPage({
  dataSource = evaluationResultsDataSource,
}: {
  dataSource?: EvaluationResultsDataSource;
}) {
  const me = useMe();
  const position = me.data?.position;
  const allowed = me.isSuccess && canReadEvaluationResults(position);
  const [offset, setOffset] = useState(0);
  const results = useQuery({
    queryKey: evaluationResultKeys.page(me.data?.id, offset),
    queryFn: ({ signal }) => dataSource.list({ limit: PAGE_SIZE, offset }, signal),
    enabled: allowed,
    retry: false,
    placeholderData: keepPreviousData,
  });
  const denied = (me.isSuccess && !allowed) || isForbidden(results.error);

  function content() {
    if (me.isPending) return <p role="status">Checking access…</p>;
    if (me.isError) {
      return (
        <div role="alert" className={card}>
          <p>{errorMessage(me.error)}</p>
          <button type="button" className={button + " mt-4"} onClick={() => void me.refetch()}>
            Retry
          </button>
        </div>
      );
    }
    if (denied) {
      return (
        <section className={card}>
          <p role="alert">{NOT_AVAILABLE}</p>
          <Link to="/dashboard" className={button + " mt-4"}>
            Back to dashboard
          </Link>
        </section>
      );
    }
    if (results.isError) {
      return (
        <div role="alert" className={card}>
          <p>{errorMessage(results.error)}</p>
          <button
            type="button"
            className={button + " mt-4"}
            onClick={() => void results.refetch()}
          >
            Retry
          </button>
        </div>
      );
    }
    if (!results.data) return <p role="status">Loading evaluation results…</p>;
    const page = results.data;
    if (page.items.length === 0) {
      return (
        <p role="status" className={card}>
          No evaluation results in your scope yet.
        </p>
      );
    }
    return (
      <>
        <ul className="space-y-4">
          {page.items.map((result) => (
            <li key={result.sectionId}>
              <SectionResult result={result} />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-brand-muted text-sm">
            Showing {page.offset + 1} to {Math.min(page.offset + page.items.length, page.total)} of{" "}
            {page.total} sections
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={button}
              disabled={offset === 0 || results.isFetching}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            >
              Previous
            </button>
            <button
              type="button"
              className={button}
              disabled={offset + page.items.length >= page.total || results.isFetching}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              Next
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 px-4 py-8 sm:px-8">
        <header>
          <nav aria-label="Breadcrumb">
            <ol className="text-brand-muted flex flex-wrap gap-1 text-sm">
              <li>
                <Link to="/dashboard" className="hover:underline">
                  Dashboard
                </Link>
                <span aria-hidden="true"> / </span>
              </li>
              <li aria-current="page">Evaluation results</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Evaluation results</h1>
          <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
            {allowed ? `${evaluationScopeLabel(position)}. ` : ""}Totals and comments only. Results
            never show who answered.
          </p>
        </header>
        {content()}
      </div>
    </DashboardLayout>
  );
}

/** One section: its totals per question and comments, or "Too few responses to show." */
function SectionResult({ result }: { result: SectionEvaluationResult }) {
  const id = useId();
  return (
    <article className={card} aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-brand-ink text-lg font-bold break-words">
            {sectionTitle(result)}
          </h2>
          {result.courseTitle && (
            <p className="text-brand-muted text-sm break-words">{result.courseTitle}</p>
          )}
          <p className="text-brand-muted text-sm break-words">
            Instructor: {result.instructorName ?? "Not assigned"}
          </p>
        </div>
        <p className="text-brand-ink text-sm font-semibold">{responses(result.responseCount)}</p>
      </div>

      {result.insufficientResponses ? (
        <div className="bg-brand-paper mt-4 rounded-xl p-4">
          <p className="text-brand-ink font-semibold">{TOO_FEW}</p>
          <p className="text-brand-muted mt-1 text-sm">
            Results appear once at least {result.minimumResponses} students answer.
          </p>
        </div>
      ) : (
        <details className="mt-4">
          <summary className="text-brand-maroon min-h-11 cursor-pointer py-2 text-sm font-semibold">
            Show results<span className="sr-only"> for {sectionTitle(result)}</span>
          </summary>
          <h3 className="text-brand-ink mt-2 text-base font-bold">Totals per question</h3>
          <ol className="mt-2 grid gap-4 lg:grid-cols-2">
            {result.questions.map((question, index) => (
              <li key={question.questionId} className="bg-brand-paper rounded-xl p-4">
                <h4 className="text-brand-ink text-sm font-semibold break-words">
                  {index + 1}. {question.text}
                </h4>
                <p className="text-brand-maroon mt-2 text-2xl font-bold">
                  {averageFormat.format(question.average)}
                  <span className="text-brand-muted ml-2 text-sm font-normal">average</span>
                </p>
                <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
                  {[...RATING_VALUES].reverse().map((rating) => (
                    <div key={rating} className="contents">
                      <dt className="text-brand-muted">
                        {rating} {SCALE_WORDS[rating]}
                      </dt>
                      <dd className="text-brand-ink text-right tabular-nums">
                        {question.counts[rating]}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
          <h3 className="text-brand-ink mt-4 text-base font-bold">Comments</h3>
          {result.comments.length === 0 ? (
            <p className="text-brand-muted mt-2 text-sm">No comments were written.</p>
          ) : (
            <ul className="mt-2 space-y-2" aria-label={`Comments for ${sectionTitle(result)}`}>
              {result.comments.map((comment, index) => (
                <li
                  key={index}
                  className="bg-brand-paper text-brand-ink rounded-lg px-4 py-3 text-sm break-words whitespace-pre-line"
                >
                  {comment}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </article>
  );
}
