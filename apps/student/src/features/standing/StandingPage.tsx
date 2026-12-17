import { AlertTriangle, Ban, CheckCircle2, Clock, Info, ShieldAlert, XCircle } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import type { AppealState, StandingAppeal, StudentStanding } from "@cbpupsis/shared/standing";

import "@cbpupsis/account/styles.css";
import { formatShortDate } from "../../lib/datetime";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import {
  APPEAL_STATE_LABELS,
  appealErrorMessage,
  reductionLabel,
  standingSentence,
} from "./standingCopy";
import { useFileStandingAppeal, useStanding, useStandingAppeals } from "./useStanding";

const CARD = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-brand-crimson hover:bg-brand-crimson-dark text-white`;
const SECONDARY = `${BUTTON} border-brand-crimson text-brand-crimson hover:bg-brand-paper border bg-white`;
const ICON = "mt-0.5 size-5 shrink-0";
const REASON_MAX = 2000;
const DOC_URL_MAX = 1000;

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** The icon beside each tier; the tier's name always sits next to it in text. */
function TierIcon({ tier }: { tier: string }) {
  if (tier === "Good Standing")
    return <CheckCircle2 aria-hidden="true" className={`${ICON} text-brand-success`} />;
  if (tier.startsWith("Warning"))
    return <AlertTriangle aria-hidden="true" className={`${ICON} text-amber-700`} />;
  if (tier === "Probation")
    return <ShieldAlert aria-hidden="true" className={`${ICON} text-brand-crimson`} />;
  if (tier === "College Dropping" || tier === "University Dismissal")
    return <Ban aria-hidden="true" className={`${ICON} text-brand-crimson`} />;
  return <Info aria-hidden="true" className={`${ICON} text-brand-ink`} />;
}

function StateIcon({ state }: { state: AppealState }) {
  if (state === "GRANTED")
    return <CheckCircle2 aria-hidden="true" className="text-brand-success size-4 shrink-0" />;
  if (state === "DENIED")
    return <XCircle aria-hidden="true" className="text-brand-crimson size-4 shrink-0" />;
  return <Clock aria-hidden="true" className="text-brand-ink size-4 shrink-0" />;
}

function LoadError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div className={`${CARD} text-center`}>
      <p role="alert" className="text-brand-ink font-semibold">
        {message}
      </p>
      <p className="text-brand-muted mt-1 text-sm">
        Check your connection and try again. If it keeps happening, contact the registrar.
      </p>
      <button type="button" onClick={onRetry} className={`${PRIMARY} mt-5`}>
        {retryLabel}
      </button>
    </div>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-brand-muted text-xs font-semibold tracking-wide uppercase">{label}</dt>
      <dd className="text-brand-ink mt-1 text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

/** US-ACAD-001: the student's standing, what it means, how it lifts, and their appeals. */
export function StandingPage() {
  const standing = useStanding();
  const appeals = useStandingAppeals();

  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <li>Academics</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              Standing
            </li>
          </ol>
        </nav>

        <div>
          <h1 className="text-brand-crimson text-3xl font-bold tracking-tight sm:text-4xl">
            Academic Standing
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-600">
            Your scholastic standing after your latest completed term, what it means for next
            term&apos;s load, and your appeals.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-7">
            {standing.isPending && (
              <div>
                <p role="status" className="sr-only">
                  Loading your standing
                </p>
                <div
                  aria-hidden="true"
                  className="bg-brand-skeleton/25 h-64 animate-pulse rounded-2xl motion-reduce:animate-none"
                />
              </div>
            )}
            {standing.isError && (
              <LoadError
                message="We couldn't load your standing."
                retryLabel="Retry"
                onRetry={() => void standing.refetch()}
              />
            )}
            {standing.isSuccess && <StandingCard standing={standing.data} />}
          </div>

          <div className="min-w-0 lg:col-span-5">
            <section aria-labelledby="standing-appeals-heading" className="space-y-4">
              <h2 id="standing-appeals-heading" className="text-brand-ink text-xl font-bold">
                My appeals
              </h2>
              {appeals.isPending && (
                <p role="status" className={`${CARD} text-brand-muted text-sm`}>
                  Loading your appeals
                </p>
              )}
              {appeals.isError && (
                <LoadError
                  message="We couldn't load your appeals."
                  retryLabel="Retry appeals"
                  onRetry={() => void appeals.refetch()}
                />
              )}
              {appeals.isSuccess && appeals.data.length === 0 && (
                <p role="status" className={`${CARD} text-brand-muted text-sm`}>
                  You have not filed a standing appeal.
                </p>
              )}
              {appeals.isSuccess && appeals.data.length > 0 && (
                <ul className="space-y-4">
                  {appeals.data.map((appeal) => (
                    <AppealItem key={appeal.appealId} appeal={appeal} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

function StandingCard({ standing }: { standing: StudentStanding }) {
  const term = standing.academicTermId ?? standing.term;

  return (
    <section aria-labelledby="standing-heading" className={CARD}>
      <h2 id="standing-heading" className="text-brand-ink text-xl font-bold">
        Current standing
      </h2>
      <p className="text-brand-ink mt-4 flex items-start gap-3 text-2xl font-bold">
        <TierIcon tier={standing.standing} />
        <span className="min-w-0 break-words">{standing.standing}</span>
      </p>
      <p className="text-brand-ink mt-3 text-sm leading-relaxed">{standingSentence(standing)}</p>

      <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Figure label="Term">{standing.term ?? "No completed term yet"}</Figure>
        <Figure label="Units failed">
          {standing.deficiencyPercentage === null
            ? "Not evaluated yet"
            : `${standing.deficiencyPercentage}%`}
        </Figure>
        <Figure label="Next term's load">{reductionLabel(standing)}</Figure>
      </dl>

      {standing.appealAvailable && term && <AppealForm term={term} />}
    </section>
  );
}

function AppealForm({ term }: { term: string }) {
  const ids = useId();
  const file = useFileStandingAppeal();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [docUrl, setDocUrl] = useState("");
  const [docUrlError, setDocUrlError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = reason.trim();
    if (!text) {
      setReasonError("Give a reason for your appeal.");
      return;
    }
    setReasonError(null);
    const link = docUrl.trim();
    if (link && !isHttpsUrl(link)) {
      setDocUrlError("Enter a link that starts with https://.");
      return;
    }
    setDocUrlError(null);
    file.mutate(
      { term, reason: text, ...(link ? { supportingDocUrl: link } : {}) },
      {
        onSuccess: () => {
          setSent(true);
          setOpen(false);
          setReason("");
          setDocUrl("");
        },
      },
    );
  }

  return (
    <div className="border-brand-border/25 mt-6 border-t pt-5">
      <p className="text-brand-muted text-sm">
        A pending appeal lifts nothing: the reduction or block stays until the Dean grants it.
      </p>
      {sent && (
        <p role="status" className="text-brand-success mt-3 flex items-start gap-2 text-sm">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>Appeal sent. It is pending review; its state shows under My appeals.</span>
        </p>
      )}
      {!open ? (
        <button
          type="button"
          className={`${PRIMARY} mt-4 w-full sm:w-auto`}
          onClick={() => {
            setOpen(true);
            setSent(false);
            file.reset();
          }}
        >
          Appeal this standing
        </button>
      ) : (
        <form
          noValidate
          aria-label="Appeal this standing"
          onSubmit={submit}
          className="mt-4 space-y-3"
        >
          <label htmlFor={`${ids}-reason`} className="text-brand-ink block text-sm font-semibold">
            Why are you appealing? (required)
          </label>
          <textarea
            id={`${ids}-reason`}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- Opened by the student's own click; focus follows it.
            autoFocus
            value={reason}
            maxLength={REASON_MAX}
            required
            aria-invalid={!!reasonError}
            aria-describedby={`${ids}-reason-help ${ids}-reason-error`}
            disabled={file.isPending}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(null);
            }}
            className="border-brand-input-border text-brand-input-text min-h-28 w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-base"
          />
          <p id={`${ids}-reason-help`} className="text-brand-muted text-xs">
            Explain what happened during the term. At most {REASON_MAX} characters.
          </p>
          <p
            id={`${ids}-reason-error`}
            role={reasonError ? "alert" : undefined}
            className="text-sm text-red-700"
          >
            {reasonError}
          </p>
          <label htmlFor={`${ids}-doc`} className="text-brand-ink block text-sm font-semibold">
            Link to a supporting document (optional)
          </label>
          <input
            id={`${ids}-doc`}
            type="url"
            inputMode="url"
            value={docUrl}
            maxLength={DOC_URL_MAX}
            aria-invalid={!!docUrlError}
            aria-describedby={`${ids}-doc-help ${ids}-doc-error`}
            disabled={file.isPending}
            onChange={(event) => {
              setDocUrl(event.target.value);
              setDocUrlError(null);
            }}
            className="border-brand-input-border text-brand-input-text w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-base"
          />
          <p id={`${ids}-doc-help`} className="text-brand-muted text-xs">
            For example a medical certificate shared from your PUP Google Drive. Share it with your
            Dean.
          </p>
          <p
            id={`${ids}-doc-error`}
            role={docUrlError ? "alert" : undefined}
            className="text-sm text-red-700"
          >
            {docUrlError}
          </p>
          {file.isError && (
            <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">{appealErrorMessage(file.error)}</span>
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="submit" className={PRIMARY} disabled={file.isPending}>
              {file.isPending ? "Sending appeal…" : "Send appeal"}
            </button>
            <button
              type="button"
              className={SECONDARY}
              disabled={file.isPending}
              onClick={() => {
                setOpen(false);
                setReasonError(null);
                file.reset();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function AppealItem({ appeal }: { appeal: StandingAppeal }) {
  const decided = appeal.state !== "PENDING_REVIEW";
  return (
    <li className={CARD}>
      <article aria-label={`Appeal for ${appeal.term}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-brand-ink min-w-0 font-bold break-words">{appeal.term}</h3>
          <p className="text-brand-ink flex items-center gap-1.5 text-sm font-semibold">
            <StateIcon state={appeal.state} />
            <span>{APPEAL_STATE_LABELS[appeal.state]}</span>
          </p>
        </div>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-brand-muted inline">Standing appealed: </dt>
            <dd className="text-brand-ink inline">{appeal.currentStanding}</dd>
          </div>
          <div>
            <dt className="text-brand-muted inline">Filed: </dt>
            <dd className="text-brand-ink inline">
              <time dateTime={appeal.createdAt}>{formatShortDate(appeal.createdAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-brand-muted">Your reason</dt>
            <dd className="text-brand-ink mt-0.5 break-words">{appeal.reason}</dd>
          </div>
          {decided && (
            <div>
              <dt className="text-brand-muted">Dean&apos;s remarks</dt>
              <dd className="text-brand-ink mt-0.5 break-words">
                {appeal.remarks ?? "No remarks given."}
              </dd>
            </div>
          )}
        </dl>
      </article>
    </li>
  );
}
