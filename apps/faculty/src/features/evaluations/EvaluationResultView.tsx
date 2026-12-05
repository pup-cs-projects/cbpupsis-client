import {
  RATING_VALUES,
  type SectionEvaluationResult,
} from "@cbpupsis/shared/evaluations/results";
import { useId } from "react";
import { gradeCard } from "../grades/gradeStyles";

/** The words for each point of the five-point scale, as the student form shows them. */
const SCALE_WORDS: Record<string, string> = {
  "1": "Poor",
  "2": "Fair",
  "3": "Satisfactory",
  "4": "Very satisfactory",
  "5": "Outstanding",
};

const TOO_FEW = "Too few responses to show.";
const averageFormat = new Intl.NumberFormat("en-PH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function responses(count: number) {
  return `${count} ${count === 1 ? "response" : "responses"}`;
}

/**
 * One section's anonymous results: totals per question and the comments (AC-FORM-001.5), or
 * only the response count when there are too few to show (AC-FORM-001.8). It shows what the API
 * returns and nothing that could name a student.
 */
export function EvaluationResultView({ result }: { result: SectionEvaluationResult }) {
  const id = useId();
  if (result.insufficientResponses) {
    return (
      <section className={gradeCard} aria-labelledby={`${id}-few`}>
        <h2 id={`${id}-few`} className="text-brand-ink text-lg font-bold">
          {TOO_FEW}
        </h2>
        <p className="text-brand-muted mt-2 text-sm">
          Results appear once at least {result.minimumResponses} students answer. So far:{" "}
          {responses(result.responseCount)}.
        </p>
      </section>
    );
  }
  return (
    <div className="space-y-6">
      <p className="text-brand-ink text-sm font-semibold">{responses(result.responseCount)}</p>
      <section aria-labelledby={`${id}-ratings`} className="space-y-4">
        <h2 id={`${id}-ratings`} className="text-brand-ink text-lg font-bold">
          Totals per question
        </h2>
        {result.questions.length === 0 ? (
          <p className={gradeCard}>No ratings were returned for this section.</p>
        ) : (
          <ol className="grid gap-4 lg:grid-cols-2">
            {result.questions.map((question, index) => (
              <li key={question.questionId} className={gradeCard}>
                <h3 className="text-brand-ink text-sm font-semibold break-words">
                  {index + 1}. {question.text}
                </h3>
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
        )}
      </section>
      <section aria-labelledby={`${id}-comments`} className={gradeCard}>
        <h2 id={`${id}-comments`} className="text-brand-ink text-lg font-bold">
          Comments
        </h2>
        <p className="text-brand-muted mt-1 text-xs">Comments are shown with no names.</p>
        {result.comments.length === 0 ? (
          <p className="text-brand-muted mt-3 text-sm">No comments were written.</p>
        ) : (
          <ul className="mt-3 space-y-2">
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
      </section>
    </div>
  );
}
