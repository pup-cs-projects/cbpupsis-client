import { Link } from "@tanstack/react-router";
import { useId, type ReactNode } from "react";

import { appealSearch, isAppealable, termSectionId } from "./appeal";
import type { CumulativeSummary, StandingStatus, TermGrades } from "./gradesTypes";

function Icon({ children, className = "size-5" }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const StarIcon = () => (
  <Icon className="size-3.5">
    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z" />
  </Icon>
);
const DocumentIcon = () => (
  <Icon>
    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
    <path d="M14 2v6h6M8 13h8M8 17h5" />
  </Icon>
);

/** Pill tint per standing. The words carry the meaning; every pair is at least 4.5:1. */
const STANDING_PILL: Record<StandingStatus, string> = {
  "Good Standing": "bg-green-100 text-green-800 border-green-700/30",
  Probationary: "bg-amber-100 text-amber-900 border-amber-700/30",
  Warning: "bg-amber-100 text-amber-900 border-amber-700/30",
  Dismissed: "bg-red-100 text-red-800 border-red-700/30",
  "Pending Evaluation": "bg-neutral-100 text-neutral-700 border-neutral-500/30",
};

const card = "border-brand-border/25 rounded-2xl border bg-white p-5 shadow-sm";

function Metric({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="grades-metric flex flex-col items-center px-3 py-1 text-center">
      <dt className="text-brand-muted text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className={`mt-1.5 text-4xl leading-none font-bold tabular-nums ${accent}`}>{value}</dd>
    </div>
  );
}

interface AcademicSummaryProps {
  summary: CumulativeSummary;
  /** The term the table shows (the newest graded one for the full transcript). */
  term: TermGrades | undefined;
}

const APPEAL_BUTTON =
  "bg-brand-crimson hover:bg-brand-crimson-dark flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-white transition-colors";

/** How an appeal moves, from the grade appeals rules: no filing deadline, 14 days to the Chair. */
const APPEAL_ROUTE =
  "An appeal goes to your instructor first. If there is no action in 14 days, it moves to the Department Chair.";

/**
 * Term GPA beside the cumulative GWA, then units earned, standing, the GWA note, and the way to
 * appeal a posted grade of the term on screen.
 */
export function AcademicSummaryCard({ summary, term }: AcademicSummaryProps) {
  const standing = term?.standingStatus ?? "Pending Evaluation";
  const hintId = useId();
  const appealable = term?.grades.filter(isAppealable) ?? [];
  const [only] = appealable;

  return (
    <section aria-labelledby="academic-summary-heading" className={`grades-panel ${card}`}>
      <h2 id="academic-summary-heading" className="text-brand-ink text-base font-bold">
        Academic Summary
      </h2>
      {term && (
        <p className="text-brand-muted mt-0.5 text-xs">
          {term.semester}, A.Y. {term.academicYear}
        </p>
      )}

      <dl className="divide-brand-border/25 border-brand-border/20 bg-brand-paper mt-4 grid grid-cols-2 divide-x rounded-xl border py-4">
        <Metric label="Term GPA" value={term?.gpa ?? "N/A"} accent="text-brand-crimson" />
        <Metric
          label="Cumulative GWA"
          value={summary.cumulativeGwa ?? "N/A"}
          accent="text-brand-ink"
        />
      </dl>

      <dl className="divide-brand-border/20 mt-4 divide-y text-sm">
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-brand-muted">Units Earned</dt>
          <dd className="text-brand-ink font-bold tabular-nums">{summary.totalUnitsEarned}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-brand-muted">Status</dt>
          <dd>
            <span
              className={`grades-pill inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STANDING_PILL[standing]}`}
            >
              {standing === "Good Standing" && <StarIcon />}
              {standing}
            </span>
          </dd>
        </div>
      </dl>

      <p className="text-brand-muted border-brand-border/20 mt-2 border-t pt-4 text-xs leading-relaxed">
        {summary.exclusionNote}
      </p>

      <div className="mt-4 border-t border-neutral-200 pt-4 print:hidden">
        <p id={hintId} className="mb-2 text-xs text-neutral-500">
          {appealable.length === 0
            ? "No posted grades to appeal in this term."
            : appealable.length === 1
              ? APPEAL_ROUTE
              : `Choose the grade with "Appeal this grade" in the table. ${APPEAL_ROUTE}`}
        </p>

        {appealable.length === 1 && only && (
          <Link
            to="/forms/grade-appeal"
            search={appealSearch(only)}
            aria-label={`Initiate Grade Appeal: ${only.courseCode}`}
            aria-describedby={hintId}
            className={APPEAL_BUTTON}
          >
            <DocumentIcon />
            Initiate Grade Appeal
          </Link>
        )}
        {appealable.length > 1 && term && (
          <a
            href={`#${termSectionId(term.termId)}`}
            aria-label="Initiate Grade Appeal: choose a grade in the table"
            aria-describedby={hintId}
            className={APPEAL_BUTTON}
          >
            <DocumentIcon />
            Initiate Grade Appeal
          </a>
        )}
      </div>
    </section>
  );
}
