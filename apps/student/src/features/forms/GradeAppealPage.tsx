import { Link, useSearch } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Clock, FileText, Send, XCircle } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  GRADE_APPEAL_ACCEPTED_TYPES,
  GRADE_APPEAL_MAX_BYTES,
  GRADE_APPEAL_REASON_MAX,
  gradeAppealErrorField,
  openGradeAppealId,
  STUDENT_GRADE_APPEAL_STATUS_LABELS,
  type GradeAppeal,
  type GradeAppealStatus,
} from "@cbpupsis/shared/forms/grade-appeals";

import "@cbpupsis/account/styles.css";
import { formatShortDate } from "../../lib/datetime";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useFileGradeAppeal, useGradeAppeal, type GradeAppealSearch } from "./useGradeAppeals";

const CARD = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-brand-crimson hover:bg-brand-crimson-dark text-white`;
const INPUT =
  "border-brand-input-border text-brand-input-text w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-base";
const LABEL = "text-brand-ink block text-sm font-semibold";
const LINK = "text-brand-crimson font-semibold underline underline-offset-2";

/** The mockup's "Primary Reason for Appeal" choices; the API stores one reason, so it leads it. */
const REASON_CATEGORIES = [
  "Calculation error: suspected mistake in grade computation",
  "Missing assignment or project grade: submitted work was not counted",
  "Data entry error: the grade looks entered incorrectly",
  "Other",
] as const;

const FILE_HELP = "One PDF, JPEG, or PNG file, up to 5 MB.";
const ACCEPT = ".pdf,.jpg,.jpeg,.png," + GRADE_APPEAL_ACCEPTED_TYPES.join(",");

function StatusIcon({ status }: { status: GradeAppealStatus }) {
  if (status === "APPROVED")
    return <CheckCircle2 aria-hidden="true" className="text-brand-success size-4 shrink-0" />;
  if (status === "REJECTED")
    return <XCircle aria-hidden="true" className="text-brand-crimson size-4 shrink-0" />;
  return <Clock aria-hidden="true" className="text-brand-ink size-4 shrink-0" />;
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-brand-muted text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className="text-brand-ink mt-1 text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

function courseOf(appeal: GradeAppeal): string {
  const course = [appeal.courseCode, appeal.courseTitle].filter(Boolean).join(" ");
  return course || "Course on record";
}

/** A client-side check that mirrors the API's limit, so an obvious mistake never uploads. */
function fileProblem(file: File | null): string | null {
  if (!file) return "Attach your evidence. " + FILE_HELP;
  if (file.size > GRADE_APPEAL_MAX_BYTES) return "The file must be at most 5 MB.";
  const typed = (GRADE_APPEAL_ACCEPTED_TYPES as readonly string[]).includes(file.type);
  const named = /\.(pdf|jpe?g|png)$/i.test(file.name);
  if (!typed && !named) return "The file must be a PDF, JPEG, or PNG up to 5 MB.";
  return null;
}

/**
 * US-FORM-002: the student appeals a posted grade with a reason and one evidence file, then
 * follows the appeal. Opened from My Grades (`?sectionId=`) or from an appeal link (`?appealId=`).
 */
export function GradeAppealPage() {
  const search = useSearch({ strict: false }) as GradeAppealSearch;

  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
            <li>Academics</li>
            <li aria-hidden="true">&gt;</li>
            <li>
              <Link to="/grades" className="hover:underline">
                Grades
              </Link>
            </li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              Appeal
            </li>
          </ol>
        </nav>

        <div>
          <h1 className="text-brand-crimson text-3xl font-bold tracking-tight sm:text-4xl">
            Grade Appeal Form
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-600">
            Ask for a formal review of a posted grade. Talk to your instructor first. Your
            instructor reviews the appeal; if it is not acted on in time, it goes up for review. An
            approved appeal never changes the mark by itself.
          </p>
        </div>

        {search.appealId ? (
          <AppealStatus key={search.appealId} appealId={search.appealId} />
        ) : search.sectionId ? (
          <AppealForm
            key={search.sectionId}
            sectionId={search.sectionId}
            course={search.course}
            mark={search.mark}
          />
        ) : (
          <section aria-label="Choose a grade" className={CARD}>
            <p className="text-brand-ink text-sm">
              Choose a posted grade on{" "}
              <Link to="/grades" className={LINK}>
                My Grades
              </Link>{" "}
              and select &ldquo;Appeal this grade&rdquo; to start an appeal.
            </p>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}

function AppealStatus({ appealId }: { appealId: string }) {
  const appeal = useGradeAppeal(appealId);
  if (appeal.isPending)
    return (
      <p role="status" className={`${CARD} text-brand-muted text-sm`}>
        Loading your grade appeal
      </p>
    );
  if (appeal.isError)
    return (
      <div className={`${CARD} text-center`}>
        <p role="alert" className="text-brand-ink font-semibold">
          We couldn&apos;t load your grade appeal. {errorMessage(appeal.error)}
        </p>
        <button type="button" onClick={() => void appeal.refetch()} className={`${PRIMARY} mt-5`}>
          Retry
        </button>
      </div>
    );
  return <AppealSummary appeal={appeal.data} />;
}

/** One appeal as its student sees it: no reviewer's name, ever. */
function AppealSummary({ appeal }: { appeal: GradeAppeal }) {
  const decided = appeal.status === "APPROVED" || appeal.status === "REJECTED";
  return (
    <section aria-labelledby="appeal-summary-heading" className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="appeal-summary-heading" className="text-brand-ink text-xl font-bold">
          Your grade appeal
        </h2>
        <p className="text-brand-ink flex items-center gap-1.5 text-sm font-semibold">
          <StatusIcon status={appeal.status} />
          <span>{STUDENT_GRADE_APPEAL_STATUS_LABELS[appeal.status]}</span>
        </p>
      </div>
      <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label="Course">{courseOf(appeal)}</Figure>
        <Figure label="Section">{appeal.sectionName ?? "Not on record"}</Figure>
        <Figure label="Mark appealed">{appeal.postedMark}</Figure>
        <Figure label="Filed">
          <time dateTime={appeal.filedAt}>{formatShortDate(appeal.filedAt)}</time>
        </Figure>
        {decided && appeal.decidedAt && (
          <Figure label="Decided">
            <time dateTime={appeal.decidedAt}>{formatShortDate(appeal.decidedAt)}</time>
          </Figure>
        )}
      </dl>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-brand-muted">Your reason</dt>
          <dd className="text-brand-ink mt-0.5 break-words whitespace-pre-line">{appeal.reason}</dd>
        </div>
        {decided && (
          <div>
            <dt className="text-brand-muted">Remarks</dt>
            <dd className="text-brand-ink mt-0.5 break-words">
              {appeal.remarks ?? "No remarks given."}
            </dd>
          </div>
        )}
      </dl>
      {(appeal.status === "APPROVED" || appeal.correctionOfEntryRequired) && (
        <p className="border-brand-border/25 text-brand-ink mt-5 flex items-start gap-2 border-t pt-4 text-sm">
          <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            File a Correction of Entry to change the mark. Your instructor files it on the grade
            correction form, and the mark changes only once it is committed.
          </span>
        </p>
      )}
    </section>
  );
}

function AppealForm({
  sectionId,
  course,
  mark,
}: {
  sectionId: string;
  course: string | undefined;
  mark: string | undefined;
}) {
  const ids = useId();
  const file = useFileGradeAppeal();
  const [category, setCategory] = useState("");
  const [explanation, setExplanation] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const failure = file.error;
  const openId = openGradeAppealId(failure);
  const field = gradeAppealErrorField(failure);
  const apiReasonError = field === "reason" ? errorMessage(failure) : null;
  const apiFileError = field === "file" ? errorMessage(failure) : null;
  const generalError =
    failure && !openId && !field
      ? failure instanceof ApiError && failure.status === 404
        ? "We couldn't find a posted grade of yours in that section. Start again from My Grades."
        : errorMessage(failure)
      : null;
  const shownReasonError = reasonError ?? apiReasonError;
  const shownFileError = fileError ?? apiFileError;

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = explanation.trim();
    const reason = category && category !== "Other" ? `${category}.\n\n${text}` : text;
    const nextReasonError = !text
      ? "Explain why you are appealing this grade."
      : reason.length > GRADE_APPEAL_REASON_MAX
        ? `Use at most ${GRADE_APPEAL_REASON_MAX} characters.`
        : null;
    const nextFileError = fileProblem(evidence);
    setReasonError(nextReasonError);
    setFileError(nextFileError);
    if (nextReasonError || nextFileError || !evidence) return;
    file.mutate({ sectionId, reason, file: evidence });
  }

  if (file.isSuccess)
    return (
      <div className="space-y-4">
        <p
          role="status"
          className={`${CARD} text-brand-ink flex items-start gap-3 text-base font-semibold`}
        >
          <Send aria-hidden="true" className="text-brand-crimson mt-0.5 size-5 shrink-0" />
          <span>Grade appeal submitted. Status: Pending Review.</span>
        </p>
        <AppealSummary appeal={file.data} />
      </div>
    );

  return (
    <form noValidate aria-label="Grade appeal" onSubmit={submit} className="space-y-6">
      <section aria-labelledby={`${ids}-details`} className="space-y-3">
        <h2 id={`${ids}-details`} className="text-brand-ink text-xl font-bold">
          Academic Details
        </h2>
        <dl className={`${CARD} grid grid-cols-1 gap-4 sm:grid-cols-2`}>
          <Figure label="Course">{course ?? "The course of the grade you chose"}</Figure>
          <Figure label="Current grade">{mark ?? "As posted"}</Figure>
        </dl>
      </section>

      <section aria-labelledby={`${ids}-rationale`} className="space-y-3">
        <h2 id={`${ids}-rationale`} className="text-brand-ink text-xl font-bold">
          Appeal Rationale
        </h2>
        <div className={`${CARD} space-y-3`}>
          <label htmlFor={`${ids}-category`} className={LABEL}>
            Primary reason for appeal (optional)
          </label>
          <select
            id={`${ids}-category`}
            value={category}
            disabled={file.isPending}
            onChange={(event) => setCategory(event.target.value)}
            className={`${INPUT} min-h-11`}
          >
            <option value="">Choose a reason</option>
            {REASON_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <label htmlFor={`${ids}-reason`} className={`${LABEL} pt-2`}>
            Detailed explanation (required)
          </label>
          <textarea
            id={`${ids}-reason`}
            value={explanation}
            maxLength={GRADE_APPEAL_REASON_MAX}
            required
            aria-invalid={!!shownReasonError}
            aria-describedby={`${ids}-reason-help ${ids}-reason-error`}
            disabled={file.isPending}
            onChange={(event) => {
              setExplanation(event.target.value);
              setReasonError(null);
            }}
            className={`${INPUT} min-h-36`}
          />
          <p id={`${ids}-reason-help`} className="text-brand-muted text-xs">
            Give a factual account of why this grade should be reviewed: dates, assignments, and
            what you discussed with your instructor.
          </p>
          <p
            id={`${ids}-reason-error`}
            role={shownReasonError ? "alert" : undefined}
            className="text-sm text-red-700"
          >
            {shownReasonError}
          </p>

          <label htmlFor={`${ids}-file`} className={`${LABEL} pt-2`}>
            Supporting evidence (required)
          </label>
          <input
            id={`${ids}-file`}
            type="file"
            accept={ACCEPT}
            required
            aria-invalid={!!shownFileError}
            aria-describedby={`${ids}-file-help ${ids}-file-error`}
            disabled={file.isPending}
            onChange={(event) => {
              setEvidence(event.target.files?.[0] ?? null);
              setFileError(null);
              file.reset();
            }}
            className={`${INPUT} file:bg-brand-paper file:text-brand-ink text-sm file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-2 file:font-semibold`}
          />
          <p id={`${ids}-file-help`} className="text-brand-muted text-xs">
            {FILE_HELP}
          </p>
          <p
            id={`${ids}-file-error`}
            role={shownFileError ? "alert" : undefined}
            className="text-sm text-red-700"
          >
            {shownFileError}
          </p>
        </div>
      </section>

      {openId && (
        <p role="alert" className={`${CARD} flex items-start gap-2 text-sm text-red-700`}>
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">
            An appeal for this grade is still open.{" "}
            <Link to="/forms/grade-appeal" search={{ appealId: openId }} className={LINK}>
              View your open appeal
            </Link>
          </span>
        </p>
      )}
      {generalError && (
        <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{generalError}</span>
        </p>
      )}

      <button type="submit" className={`${PRIMARY} w-full sm:w-auto`} disabled={file.isPending}>
        {file.isPending ? "Submitting appeal…" : "Submit appeal"}
      </button>
    </form>
  );
}
