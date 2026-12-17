import { errorMessage } from "@cbpupsis/shared/api";
import {
  EVALUATION_COMMENT_MAX_LENGTH,
  type EvaluableSection,
  type EvaluationQuestion,
  type RatingScale,
} from "@cbpupsis/shared/evaluations/student";
import { Link } from "@tanstack/react-router";
import { Send } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { DashboardLayout } from "../dashboard/DashboardLayout";
import {
  periodRange,
  submitErrorMessage,
  useEvaluations,
  useSubmitEvaluation,
} from "./useEvaluations";

// The same look as the grade appeal form (Figma 1223-17297): a maroon title, a short intro,
// and white cards under plain section headings.
const card = "border-brand-border/25 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";
const sectionHeading = "text-brand-ink text-lg font-bold sm:text-xl";
const fieldLabel = "text-brand-ink block text-sm font-semibold";
const readOnlyField =
  "border-brand-border/40 text-brand-ink mt-2 min-h-11 rounded-xl border bg-neutral-50 px-4 py-2.5 text-sm break-words";
const primaryButton =
  "bg-brand-maroon hover:bg-brand-maroon-dark inline-flex min-h-11 items-center justify-center rounded-xl px-6 text-sm font-semibold text-white disabled:opacity-60";
const secondaryButton =
  "border-brand-maroon text-brand-maroon inline-flex min-h-11 items-center justify-center rounded-xl border bg-white px-5 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-60";

/** The words for each point of the five-point scale (NBC 461 rating scale). */
const SCALE_WORDS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Satisfactory",
  4: "Very satisfactory",
  5: "Outstanding",
};

const ANONYMITY_NOTICE = "Your name is not stored with your answers.";

function courseLabel(section: EvaluableSection) {
  return [section.courseCode, section.courseTitle].filter(Boolean).join(" ") || section.sectionName;
}

/** The short name a button or message uses: course code and section, never the student. */
function shortLabel(section: EvaluableSection) {
  return [section.courseCode, section.sectionName].filter(Boolean).join(", ");
}

function scalePoints(scale: RatingScale) {
  const points: number[] = [];
  for (let value = scale.max; value >= scale.min; value -= 1) points.push(value);
  return points;
}

/** US-FORM-001: the student's sections to evaluate, and the form to rate each one once. */
export function EvaluationsPage() {
  const evaluations = useEvaluations();
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const sentNotice = useRef<HTMLDivElement>(null);
  const openers = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (sent) sentNotice.current?.focus();
  }, [sent]);

  const data = evaluations.data;
  const open = data?.sections.find((section) => section.sectionId === openSectionId) ?? null;

  function closeForm(sectionId: string) {
    setOpenSectionId(null);
    // Back to the button that opened the form, when it is still there.
    requestAnimationFrame(() => openers.current.get(sectionId)?.focus());
  }

  function body() {
    if (evaluations.isPending) {
      return (
        <div className={card}>
          <p role="status" className="text-brand-muted text-sm">
            Loading your evaluations
          </p>
        </div>
      );
    }
    if (evaluations.isError) {
      return (
        <div role="alert" className={card}>
          <h2 className="text-brand-ink text-lg font-bold">We could not load your evaluations</h2>
          <p className="text-brand-muted mt-2 text-sm">{errorMessage(evaluations.error)}</p>
          <button
            type="button"
            className={`${primaryButton} mt-4`}
            onClick={() => void evaluations.refetch()}
          >
            Retry
          </button>
        </div>
      );
    }
    if (!data?.period) {
      return (
        <div className={card}>
          <p role="status" className="text-brand-muted text-sm">
            No evaluation period is set up yet. Check back when your college opens evaluations.
          </p>
        </div>
      );
    }
    const range = periodRange(data.period.opensAt, data.period.closesAt);
    const isOpen = data.period.isOpen;
    return (
      <>
        <section aria-labelledby="evaluation-period-heading" className={card}>
          <h2 id="evaluation-period-heading" className={sectionHeading}>
            Evaluation period
          </h2>
          <p className="text-brand-ink mt-2 text-sm">
            {isOpen
              ? `Evaluations are open ${range}.`
              : `Evaluations are not open now. The evaluation period runs ${range}.`}
          </p>
        </section>

        {sent && (
          <div
            ref={sentNotice}
            tabIndex={-1}
            role="status"
            className={`${card} flex items-start gap-3`}
          >
            <Send className="text-brand-maroon mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-brand-maroon font-bold">Evaluation sent</p>
              <p className="text-brand-ink mt-1 text-sm">Thank you. {sent} now shows as Done.</p>
            </div>
          </div>
        )}

        <section aria-labelledby="evaluation-classes-heading" className="space-y-3">
          <h2 id="evaluation-classes-heading" className={sectionHeading}>
            Your classes
          </h2>
          {data.sections.length === 0 ? (
            <div className={card}>
              <p role="status" className="text-brand-muted text-sm">
                You have no enrolled classes to evaluate this term.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {data.sections.map((section) => (
                <li key={section.sectionId} className={card}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="text-brand-maroon min-w-0 font-bold break-words">
                      {courseLabel(section)}
                    </h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        section.evaluated
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      <span className="sr-only">Status: </span>
                      {section.evaluated ? "Done" : "To do"}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                    <dt className="text-brand-muted">Section</dt>
                    <dd className="text-brand-ink break-words">{section.sectionName}</dd>
                    <dt className="text-brand-muted">Instructor</dt>
                    <dd className="text-brand-ink break-words">
                      {section.instructorName ?? "Not assigned yet"}
                    </dd>
                  </dl>
                  {isOpen && !section.evaluated && (
                    <button
                      type="button"
                      ref={(node) => {
                        if (node) openers.current.set(section.sectionId, node);
                        else openers.current.delete(section.sectionId);
                      }}
                      className={`${secondaryButton} mt-4`}
                      aria-expanded={openSectionId === section.sectionId}
                      aria-label={`Evaluate ${shortLabel(section)}`}
                      onClick={() => {
                        setSent(null);
                        setOpenSectionId(section.sectionId);
                      }}
                    >
                      Evaluate
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {open && (
          <EvaluationForm
            key={open.sectionId}
            section={open}
            questions={data.questions}
            scale={data.scale}
            onSent={() => {
              setOpenSectionId(null);
              setSent(shortLabel(open));
            }}
            onCancel={() => closeForm(open.sectionId)}
          />
        )}
      </>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="text-brand-muted flex flex-wrap items-center gap-1.5 text-sm">
            <li>Forms &amp; Requests</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              Evaluations
            </li>
          </ol>
        </nav>
        <header>
          <h1 className="text-brand-maroon text-3xl font-bold tracking-tight sm:text-4xl">
            Faculty Evaluation
          </h1>
          <p className="text-brand-ink mt-2 max-w-3xl text-sm leading-relaxed sm:text-base">
            Rate each of your instructors once this term. Your answers help improve teaching, and
            your instructor sees only totals and comments with no name attached.
          </p>
        </header>
        {body()}
        <p className="text-brand-muted text-sm">
          <Link to="/dashboard" className="text-brand-crimson font-semibold underline">
            Back to dashboard
          </Link>
        </p>
      </div>
    </DashboardLayout>
  );
}

function EvaluationForm({
  section,
  questions,
  scale,
  onSent,
  onCancel,
}: {
  section: EvaluableSection;
  questions: EvaluationQuestion[];
  scale: RatingScale;
  onSent: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const submit = useSubmitEvaluation();
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const points = scalePoints(scale);

  // Keyboard users land on the form when it opens.
  useEffect(() => heading.current?.focus(), []);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submit.isPending) return;
    const unanswered = questions.filter((question) => ratings[question.id] === undefined);
    setMissing(unanswered.map((question) => question.id));
    if (unanswered.length > 0) {
      const first = unanswered[0]!;
      document.querySelector<HTMLInputElement>(`input[name="${id}-${first.id}"]`)?.focus();
      return;
    }
    submit.mutate(
      {
        sectionId: section.sectionId,
        ratings: Object.fromEntries(
          questions.map((question) => [question.id, ratings[question.id]!]),
        ),
        comment: comment.trim() || null,
      },
      { onSuccess: onSent },
    );
  }

  const problem =
    missing.length > 0
      ? `Rate every question before you send. ${missing.length} ${
          missing.length === 1 ? "question is" : "questions are"
        } not rated yet.`
      : submit.isError
        ? submitErrorMessage(submit.error)
        : null;

  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4">
      <h2 id={`${id}-title`} ref={heading} tabIndex={-1} className={sectionHeading}>
        Evaluate {shortLabel(section)}
      </h2>

      <div className={card}>
        <h3 className="text-brand-ink text-base font-bold">Class details</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className={fieldLabel}>Course</p>
            <p className={readOnlyField}>{courseLabel(section)}</p>
          </div>
          <div>
            <p className={fieldLabel}>Course instructor</p>
            <p className={readOnlyField}>{section.instructorName ?? "Not assigned yet"}</p>
          </div>
        </div>
      </div>

      <form
        noValidate
        onSubmit={handleSubmit}
        aria-labelledby={`${id}-title`}
        className="space-y-4"
      >
        <div className={card}>
          <h3 className="text-brand-ink text-base font-bold">Ratings</h3>
          {/* Said before the first question (SRS 4.3), so the student knows what is kept. */}
          <p className="border-brand-maroon/30 bg-brand-paper text-brand-ink mt-3 rounded-xl border px-4 py-3 text-sm font-semibold">
            {ANONYMITY_NOTICE}
          </p>
          <p className="text-brand-muted mt-3 text-sm">
            Rate every question from {scale.min} ({SCALE_WORDS[scale.min] ?? "lowest"}) to{" "}
            {scale.max} ({SCALE_WORDS[scale.max] ?? "highest"}).
          </p>
          <ol className="mt-4 space-y-5">
            {questions.map((question, index) => {
              const isMissing = missing.includes(question.id);
              return (
                <li key={question.id}>
                  <fieldset aria-describedby={isMissing ? `${id}-${question.id}-error` : undefined}>
                    <legend className="text-brand-ink text-sm font-semibold">
                      {index + 1}. {question.text}
                    </legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {points.map((value) => {
                        const checked = ratings[question.id] === value;
                        return (
                          <label
                            key={value}
                            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
                              checked
                                ? "border-brand-maroon bg-brand-maroon/10 text-brand-maroon font-semibold"
                                : "border-brand-border/40 text-brand-ink bg-white"
                            }`}
                          >
                            <input
                              type="radio"
                              className="accent-brand-maroon size-4"
                              name={`${id}-${question.id}`}
                              value={value}
                              checked={checked}
                              onChange={() => {
                                setRatings((current) => ({ ...current, [question.id]: value }));
                                setMissing((current) => current.filter((q) => q !== question.id));
                              }}
                            />
                            <span>
                              {value}
                              {SCALE_WORDS[value] ? ` ${SCALE_WORDS[value]}` : ""}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {isMissing && (
                      <p id={`${id}-${question.id}-error`} className="mt-1 text-sm text-red-800">
                        Choose a rating for this question.
                      </p>
                    )}
                  </fieldset>
                </li>
              );
            })}
          </ol>
        </div>

        <div className={card}>
          <h3 className="text-brand-ink text-base font-bold">Comment</h3>
          <label htmlFor={`${id}-comment`} className={`${fieldLabel} mt-3`}>
            Comment for your instructor (optional)
          </label>
          <textarea
            id={`${id}-comment`}
            className="border-brand-border/40 focus:border-brand-maroon text-brand-ink mt-2 w-full rounded-xl border px-4 py-3 text-sm"
            rows={5}
            maxLength={EVALUATION_COMMENT_MAX_LENGTH}
            aria-describedby={`${id}-comment-help`}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
          <p id={`${id}-comment-help`} className="text-brand-muted mt-1 text-xs">
            Do not write your name. {comment.length} of {EVALUATION_COMMENT_MAX_LENGTH} characters.
          </p>
        </div>

        {problem && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            {problem}
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            className={primaryButton}
            disabled={submit.isPending}
            aria-busy={submit.isPending}
          >
            {submit.isPending ? "Sending..." : "Send evaluation"}
          </button>
          <button type="button" className={secondaryButton} onClick={onCancel}>
            {submit.isError ? "Close" : "Cancel"}
          </button>
        </div>
      </form>
    </section>
  );
}
