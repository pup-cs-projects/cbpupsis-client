import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  GRADE_APPEAL_REMARKS_MAX,
  gradeAppealEvidenceName,
  REVIEW_GRADE_APPEAL_STATUS_LABELS,
  type GradeAppealDecision,
  type GradeAppealDecisionKind,
  type GradeAppealDecisionResult,
  type GradeAppealPage,
  type GradeAppealReview,
  type GradeAppealStatus,
  type PageQuery,
} from "@cbpupsis/shared/forms/grade-appeals";

import { ModalDialog } from "../components/ModalDialog";
import { saveBlob } from "../lib/saveBlob";

const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " bg-brand-maroon! text-white! hover:bg-brand-maroon-dark! border-brand-maroon";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";
const field =
  "border-brand-input-border focus-visible:outline-offset-0! min-h-28 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";

export const GRADE_APPEAL_PAGE_SIZE = 20;

/** What the faculty and admin pages call; each portal binds it to its own session. */
export interface GradeAppealReviewSource {
  list: (query: PageQuery, signal?: AbortSignal) => Promise<GradeAppealPage>;
  decide: (appealId: string, input: GradeAppealDecision) => Promise<GradeAppealDecisionResult>;
  /** The student's evidence file. */
  evidence: (appealId: string) => Promise<Blob>;
}

const DECISION_COPY: Record<GradeAppealDecisionKind, { title: string; done: string }> = {
  APPROVE: { title: "Approve appeal", done: "Appeal approved." },
  REJECT: { title: "Reject appeal", done: "Appeal rejected." },
};

/** Icon beside each status; the status's name always sits next to it in text. */
function StatusIcon({ status }: { status: GradeAppealStatus }) {
  const common = {
    "aria-hidden": true,
    focusable: false,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: "size-4 shrink-0",
  } as const;
  if (status === "APPROVED")
    return (
      <svg {...common} className={common.className + " text-brand-success"}>
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  if (status === "REJECTED")
    return (
      <svg {...common} className={common.className + " text-brand-maroon"}>
        <circle cx="12" cy="12" r="10" />
        <path d="m15 9-6 6M9 9l6 6" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}

function gradeAppealStudent(appeal: GradeAppealReview): string {
  return appeal.studentName ?? appeal.studentNumber ?? "Student";
}

function course(appeal: GradeAppealReview): string {
  return [appeal.courseCode, appeal.courseTitle].filter(Boolean).join(" ") || "Course on record";
}

const FILE_KINDS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG image",
  "image/png": "PNG image",
};

function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The evidence on record, as its type and size: "PDF, 2 KB". */
function evidenceSummary(appeal: GradeAppealReview): string {
  return `${FILE_KINDS[appeal.evidenceContentType] ?? "File"}, ${fileSize(appeal.evidenceSize)}`;
}

/** The evidence's type and size, and a button that saves the file. */
function Evidence({
  appeal,
  load,
}: {
  appeal: GradeAppealReview;
  load: GradeAppealReviewSource["evidence"];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const errorId = useId();
  const student = gradeAppealStudent(appeal);

  async function download() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      saveBlob(await load(appeal.appealId), gradeAppealEvidenceName(appeal.evidenceContentType));
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.status === 404
          ? "This file is not available."
          : `We couldn't download the file. ${errorMessage(failure)}`,
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <p className="whitespace-nowrap">{evidenceSummary(appeal)}</p>
      {/* aria-disabled, not disabled: the button keeps keyboard focus while the file loads. */}
      <button
        type="button"
        className={
          button + " mt-2 whitespace-nowrap aria-disabled:cursor-default aria-disabled:opacity-70"
        }
        aria-label={busy ? `Downloading evidence of ${student}` : `Download evidence of ${student}`}
        aria-disabled={busy || undefined}
        aria-describedby={error ? errorId : undefined}
        onClick={() => void download()}
      >
        {busy ? "Downloading…" : "Download evidence"}
      </button>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-brand-maroon mt-2 max-w-48 text-xs break-words"
        >
          {error}
        </p>
      )}
    </>
  );
}

const filedDate = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(
    new Date(iso),
  );

/**
 * US-FORM-002: the reviewers' list of grade appeals, shared by the faculty page and the admin
 * page. It shows exactly the rows the API returns; `canDecide` only says which rows carry
 * Approve and Reject (the API still refuses anyone else).
 */
export function GradeAppealReviewList({
  source,
  decider,
  canDecide,
  label,
  emptyText,
  afterApproval,
  onForbidden,
}: {
  source: GradeAppealReviewSource;
  /** Whether this caller decides at all: adds the Decision column. */
  decider: boolean;
  /** Which rows this caller may decide now. */
  canDecide: (appeal: GradeAppealReview) => boolean;
  label: string;
  emptyText: string;
  /** Shown with an approval's notice, such as a link to the Correction of Entry form. */
  afterApproval?: ReactNode;
  onForbidden?: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState<GradeAppealPage | null>(null);
  const [settled, setSettled] = useState<{ key: string; error: unknown } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [alreadyDecided, setAlreadyDecided] = useState<ReadonlySet<string>>(new Set());
  const [deciding, setDeciding] = useState<{
    appeal: GradeAppealReview;
    decision: GradeAppealDecisionKind;
  } | null>(null);
  const requestKey = `${offset}:${reload}`;
  const loading = settled?.key !== requestKey;
  const loadError = loading ? null : settled.error;

  useEffect(() => {
    const controller = new AbortController();
    source
      .list({ limit: GRADE_APPEAL_PAGE_SIZE, offset }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setPage(result);
        setSettled({ key: requestKey, error: null });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setSettled({ key: requestKey, error: failure });
      });
    return () => controller.abort();
  }, [source, offset, requestKey]);

  const listForbidden = loadError instanceof ApiError && loadError.status === 403;
  useEffect(() => {
    if (listForbidden) onForbidden?.();
  }, [listForbidden, onForbidden]);

  const refresh = useCallback(() => setReload((count) => count + 1), []);

  function replaceRow(updated: GradeAppealReview) {
    setPage((current) =>
      current
        ? {
            ...current,
            items: current.items.map((row) => (row.appealId === updated.appealId ? updated : row)),
          }
        : current,
    );
  }

  const items = page?.items ?? [];
  const total = page?.total ?? 0;

  return (
    <section className={card + " space-y-4"} aria-label={label}>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      {notice && (
        <div role="status" className="border-brand-maroon/30 bg-brand-paper rounded-lg border p-3">
          <p className="text-brand-ink text-sm font-semibold">{notice}</p>
          {afterApproval && <div className="mt-2 text-sm">{afterApproval}</div>}
        </div>
      )}
      {loading && !page ? (
        <p role="status">Loading grade appeals…</p>
      ) : loadError ? (
        <div role="alert" className="text-sm">
          <p>We couldn&apos;t load the grade appeals. {errorMessage(loadError)}</p>
          <button type="button" className={button + " mt-3"} onClick={refresh}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-brand-muted py-6 text-sm">{emptyText}</p>
      ) : (
        <>
          <div
            className="focus-visible:outline-brand-maroon overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
            role="region"
            aria-label="Grade appeals table"
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
            tabIndex={0}
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{label}</caption>
              <thead className="bg-brand-maroon text-white">
                <tr>
                  {["Student", "Course", "Mark", "Reason", "File", "Status", "Remarks"].map(
                    (text) => (
                      <th scope="col" className="px-4 py-3 whitespace-nowrap" key={text}>
                        {text}
                      </th>
                    ),
                  )}
                  {decider && (
                    <th scope="col" className="px-4 py-3">
                      Decision
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {items.map((appeal) => (
                  <tr key={appeal.appealId} className="border-brand-border/25 border-b">
                    <th scope="row" className="px-4 py-4 align-top font-medium">
                      <p>{gradeAppealStudent(appeal)}</p>
                      {appeal.studentName && appeal.studentNumber && (
                        <p className="text-brand-muted mt-1 text-xs font-normal">
                          {appeal.studentNumber}
                        </p>
                      )}
                      <p className="text-brand-muted mt-1 text-xs font-normal">
                        Filed {filedDate(appeal.filedAt)}
                      </p>
                    </th>
                    <td className="px-4 py-4 align-top">
                      <p>{course(appeal)}</p>
                      {appeal.sectionName && (
                        <p className="text-brand-muted mt-1 text-xs">{appeal.sectionName}</p>
                      )}
                    </td>
                    <td className="px-4 py-4 align-top font-semibold">{appeal.postedMark}</td>
                    <td className="max-w-xs px-4 py-4 align-top break-words whitespace-pre-line">
                      {appeal.reason}
                    </td>
                    <td className="px-4 py-4 align-top">
                      <Evidence appeal={appeal} load={source.evidence} />
                    </td>
                    <td className="px-4 py-4 align-top">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <StatusIcon status={appeal.status} />
                        {REVIEW_GRADE_APPEAL_STATUS_LABELS[appeal.status]}
                      </span>
                      {alreadyDecided.has(appeal.appealId) && (
                        <p className="text-brand-maroon mt-1 text-xs font-semibold">
                          Already decided.
                        </p>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-4 align-top break-words">
                      {appeal.remarks ?? <span className="text-brand-muted">None yet</span>}
                    </td>
                    {decider && (
                      <td className="px-4 py-3 align-top">
                        {canDecide(appeal) ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className={primary}
                              aria-label={`Approve appeal of ${gradeAppealStudent(appeal)}`}
                              onClick={() => {
                                setMessage(null);
                                setNotice(null);
                                setDeciding({ appeal, decision: "APPROVE" });
                              }}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className={button}
                              aria-label={`Reject appeal of ${gradeAppealStudent(appeal)}`}
                              onClick={() => {
                                setMessage(null);
                                setNotice(null);
                                setDeciding({ appeal, decision: "REJECT" });
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-brand-muted">No action</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > GRADE_APPEAL_PAGE_SIZE && (
            <nav
              aria-label="Grade appeal pages"
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-brand-muted text-sm">
                {offset + 1} to {Math.min(offset + items.length, total)} of {total}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={button}
                  disabled={offset === 0 || loading}
                  onClick={() => setOffset(Math.max(0, offset - GRADE_APPEAL_PAGE_SIZE))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className={button}
                  disabled={offset + GRADE_APPEAL_PAGE_SIZE >= total || loading}
                  onClick={() => setOffset(offset + GRADE_APPEAL_PAGE_SIZE)}
                >
                  Next
                </button>
              </div>
            </nav>
          )}
        </>
      )}

      {decider && deciding && (
        <DecisionDialog
          key={`${deciding.appeal.appealId}:${deciding.decision}`}
          appeal={deciding.appeal}
          decision={deciding.decision}
          source={source}
          onClose={() => setDeciding(null)}
          onDecided={(updated, decision) => {
            setDeciding(null);
            replaceRow(updated);
            setMessage(DECISION_COPY[decision].done);
            setNotice(updated.notice);
          }}
          onAlreadyDecided={(appealId) => {
            setDeciding(null);
            setAlreadyDecided((ids) => new Set(ids).add(appealId));
            refresh();
          }}
          onNotFound={() => {
            setDeciding(null);
            setMessage("That appeal is no longer available to you.");
            refresh();
          }}
          onForbidden={() => {
            setDeciding(null);
            if (onForbidden) onForbidden();
            else setMessage("You may not decide this appeal.");
          }}
        />
      )}
    </section>
  );
}

function DecisionDialog({
  appeal,
  decision,
  source,
  onClose,
  onDecided,
  onAlreadyDecided,
  onNotFound,
  onForbidden,
}: {
  appeal: GradeAppealReview;
  decision: GradeAppealDecisionKind;
  source: GradeAppealReviewSource;
  onClose: () => void;
  onDecided: (appeal: GradeAppealDecisionResult, decision: GradeAppealDecisionKind) => void;
  onAlreadyDecided: (appealId: string) => void;
  onNotFound: () => void;
  onForbidden: () => void;
}) {
  const ids = useId();
  const [remarks, setRemarks] = useState("");
  const [remarksError, setRemarksError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const remarksRef = useRef<HTMLTextAreaElement>(null);
  const copy = DECISION_COPY[decision];
  const required = decision === "REJECT";
  const missing = "Give remarks to reject this appeal.";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    const text = remarks.trim();
    if (required && !text) {
      setRemarksError(missing);
      remarksRef.current?.focus();
      return;
    }
    running.current = true;
    setBusy(true);
    setError(null);
    setRemarksError(null);
    try {
      onDecided(
        await source.decide(appeal.appealId, { decision, ...(text ? { remarks: text } : {}) }),
        decision,
      );
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.status === 403) return onForbidden();
        if (failure.code === "REQUEST_ALREADY_DECIDED") return onAlreadyDecided(appeal.appealId);
        if (failure.code === "RESOURCE_NOT_FOUND" || failure.status === 404) return onNotFound();
        if (failure.code === "DECISION_REMARKS_REQUIRED") {
          setRemarksError(missing);
          return;
        }
      }
      setError(errorMessage(failure));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <ModalDialog open title={copy.title} busy={busy} onClose={onClose}>
      <p className="mt-3 text-sm">
        {gradeAppealStudent(appeal)}, {course(appeal)}: {appeal.postedMark}
      </p>
      <form noValidate onSubmit={(event) => void submit(event)} className="mt-4">
        <label htmlFor={`${ids}-remarks`} className="block text-sm font-medium">
          {required ? "Remarks (required)" : "Remarks (optional)"}
        </label>
        <textarea
          id={`${ids}-remarks`}
          ref={remarksRef}
          data-initial-focus
          className={field + " mt-2"}
          value={remarks}
          maxLength={GRADE_APPEAL_REMARKS_MAX}
          required={required}
          disabled={busy}
          aria-invalid={!!remarksError}
          aria-describedby={`${ids}-help ${ids}-error`}
          onChange={(event) => {
            setRemarks(event.target.value);
            setRemarksError(null);
          }}
        />
        <p id={`${ids}-help`} className="text-brand-muted mt-1 text-xs">
          The student sees these remarks with the decision.
        </p>
        <p
          id={`${ids}-error`}
          role={remarksError ? "alert" : undefined}
          className="mt-1 text-xs text-red-700"
        >
          {remarksError}
        </p>
        {error && (
          <p role="alert" className="text-brand-maroon mt-3 text-sm">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" className={button} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={primary} disabled={busy}>
            {busy ? "Saving decision…" : copy.title}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
