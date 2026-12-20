import { AlertTriangle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  holdLabel,
  holdsFromDetails,
  rejectedStepLabel,
  SHIFT_STATE_LABELS,
  SHIFT_STATE_STEPS,
  shiftTargetLabel,
  type ShiftRequest,
  type ShiftRequestState,
} from "@cbpupsis/shared/forms/shift-requests";

import "@cbpupsis/account/styles.css";
import { formatShortDate } from "../../lib/datetime";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useFileShiftRequest, useShiftRequests, useShiftTargetPrograms } from "./useShiftRequests";

const CARD = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-brand-crimson hover:bg-brand-crimson-dark text-white`;
const INPUT =
  "border-brand-input-border text-brand-input-text w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-base";
const REASON_MAX = 2000;

/** The anchor each request in "My shift requests" carries, so a refusal can point at it. */
function shiftRequestAnchor(requestId: string): string {
  return `shift-request-${requestId}`;
}

function StateIcon({ state }: { state: ShiftRequestState }) {
  if (state === "APPLIED")
    return <CheckCircle2 aria-hidden="true" className="text-brand-success size-4 shrink-0" />;
  if (state === "REJECTED")
    return <XCircle aria-hidden="true" className="text-brand-crimson size-4 shrink-0" />;
  return <Clock aria-hidden="true" className="text-brand-ink size-4 shrink-0" />;
}

function programLabel(code: string | null, name: string | null): string {
  if (code && name) return `${code} (${name})`;
  return code ?? name ?? "Program not on record";
}

/** US-FORM-004: the student files a shift request and follows it through each step. */
export function ShiftRequestPage() {
  const requests = useShiftRequests();

  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <li>Forms &amp; Requests</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              Shift Program
            </li>
          </ol>
        </nav>

        <div>
          <h1 className="text-brand-crimson text-3xl font-bold tracking-tight sm:text-4xl">
            Shift to Another Program
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-600">
            Ask to move to another program. The Dean of your current college releases the request,
            the Dean of the target college accepts it, then the Registrar applies it. The program
            and curriculum change right away.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <ShiftRequestForm />
          </div>

          <div className="min-w-0 lg:col-span-5">
            <section aria-labelledby="shift-requests-heading" className="space-y-4">
              <h2 id="shift-requests-heading" className="text-brand-ink text-xl font-bold">
                My shift requests
              </h2>
              {requests.isPending && (
                <p role="status" className={`${CARD} text-brand-muted text-sm`}>
                  Loading your shift requests
                </p>
              )}
              {requests.isError && (
                <div className={`${CARD} text-center`}>
                  <p role="alert" className="text-brand-ink font-semibold">
                    We couldn&apos;t load your shift requests.
                  </p>
                  <p className="text-brand-muted mt-1 text-sm">
                    Check your connection and try again. If it keeps happening, contact the
                    registrar.
                  </p>
                  <button
                    type="button"
                    onClick={() => void requests.refetch()}
                    className={`${PRIMARY} mt-5`}
                  >
                    Retry
                  </button>
                </div>
              )}
              {requests.isSuccess && requests.data.length === 0 && (
                <p role="status" className={`${CARD} text-brand-muted text-sm`}>
                  You have not filed a shift request.
                </p>
              )}
              {requests.isSuccess && requests.data.length > 0 && (
                <ul className="space-y-4">
                  {requests.data.map((request) => (
                    <RequestItem key={request.requestId} request={request} />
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

function FileError({ error }: { error: unknown }) {
  if (error instanceof ApiError && error.code === "SHIFT_HOLD_OPEN") {
    const holds = holdsFromDetails(error.details);
    return (
      <div role="alert" className="flex items-start gap-2 text-sm text-red-700">
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0">
          <p>Resolve your open holds before you request a shift:</p>
          {holds.length > 0 ? (
            <ul className="mt-1 list-disc space-y-1 pl-5 break-words">
              {holds.map((hold, index) => (
                <li key={`${hold.office}-${index}`}>{holdLabel(hold)}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 break-words">{errorMessage(error)}</p>
          )}
        </div>
      </div>
    );
  }
  if (error instanceof ApiError && error.code === "SHIFT_REQUEST_ALREADY_OPEN") {
    const openId = typeof error.details?.requestId === "string" ? error.details.requestId : null;
    return (
      <div role="alert" className="flex items-start gap-2 text-sm text-red-700">
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p className="min-w-0">
          You already have an open shift request. Wait for it to be decided before you file another.{" "}
          {openId && (
            <a
              href={`#${shiftRequestAnchor(openId)}`}
              className="text-brand-crimson font-semibold underline"
            >
              View your open request
            </a>
          )}
        </p>
      </div>
    );
  }
  const message =
    error instanceof ApiError && (error.code === "RESOURCE_NOT_FOUND" || error.status === 404)
      ? "That program is no longer open for shifting. Choose another program and try again."
      : `We couldn't send your shift request. ${errorMessage(error)}`;
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </p>
  );
}

function ShiftRequestForm() {
  const ids = useId();
  const file = useFileShiftRequest();
  const programs = useShiftTargetPrograms();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [filed, setFiled] = useState<ShiftRequest | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const target = code;
    const text = reason.trim();
    setCodeError(target ? null : "Choose the program you want to shift to.");
    setReasonError(text ? null : "Give a reason for your shift.");
    if (!target || !text) return;
    setFiled(null);
    file.mutate(
      { targetProgramCode: target, reason: text },
      {
        onSuccess: (request) => {
          setFiled(request);
          setCode("");
          setReason("");
        },
      },
    );
  }

  return (
    <section aria-labelledby="shift-form-heading" className={CARD}>
      <h2 id="shift-form-heading" className="text-brand-ink text-xl font-bold">
        Request a shift
      </h2>
      <p className="text-brand-muted mt-1 text-sm">
        You need no open holds and no other open shift request to file.
      </p>

      {filed && (
        <div role="status" className="text-brand-success mt-4 flex items-start gap-2 text-sm">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0">
            Shift request sent. State: {SHIFT_STATE_LABELS[filed.state]}.{" "}
            {SHIFT_STATE_STEPS[filed.state]}
          </p>
        </div>
      )}

      <form noValidate aria-label="Request a shift" onSubmit={submit} className="mt-4 space-y-3">
        <label htmlFor={`${ids}-code`} className="text-brand-ink block text-sm font-semibold">
          Target program (required)
        </label>
        <select
          id={`${ids}-code`}
          value={code}
          required
          aria-invalid={!!codeError}
          aria-describedby={`${ids}-code-help ${ids}-code-error`}
          disabled={file.isPending || !programs.isSuccess || programs.data.length === 0}
          onChange={(event) => {
            setCode(event.target.value);
            setCodeError(null);
          }}
          className={INPUT}
        >
          <option value="">{programs.isPending ? "Loading programs…" : "Choose a program"}</option>
          {programs.data?.map((program) => (
            <option key={program.id} value={program.code}>
              {shiftTargetLabel(program)}
            </option>
          ))}
        </select>
        <p id={`${ids}-code-help`} className="text-brand-muted text-xs">
          {programs.isSuccess && programs.data.length === 0
            ? "No other programs are open for shifting right now. Ask the Registrar."
            : "Active programs other than your own, with the college that offers each."}
        </p>
        {programs.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-700">
            <span>We couldn&apos;t load the programs.</span>
            <button
              type="button"
              onClick={() => void programs.refetch()}
              className="text-brand-crimson font-semibold underline"
            >
              Retry loading programs
            </button>
          </div>
        )}
        <p
          id={`${ids}-code-error`}
          role={codeError ? "alert" : undefined}
          className="text-sm text-red-700"
        >
          {codeError}
        </p>

        <label htmlFor={`${ids}-reason`} className="text-brand-ink block text-sm font-semibold">
          Why do you want to shift? (required)
        </label>
        <textarea
          id={`${ids}-reason`}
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
          className={`${INPUT} min-h-28`}
        />
        <p id={`${ids}-reason-help`} className="text-brand-muted text-xs">
          Both Deans read this. At most {REASON_MAX} characters.
        </p>
        <p
          id={`${ids}-reason-error`}
          role={reasonError ? "alert" : undefined}
          className="text-sm text-red-700"
        >
          {reasonError}
        </p>

        {file.isError && <FileError error={file.error} />}

        <button type="submit" className={`${PRIMARY} w-full sm:w-auto`} disabled={file.isPending}>
          {file.isPending ? "Sending shift request…" : "Send shift request"}
        </button>
      </form>
    </section>
  );
}

function RequestItem({ request }: { request: ShiftRequest }) {
  const rejectedAt = request.state === "REJECTED" ? rejectedStepLabel(request.rejectedStep) : null;
  return (
    <li className={CARD}>
      <article
        id={shiftRequestAnchor(request.requestId)}
        tabIndex={-1}
        aria-label={`Shift to ${request.targetProgramCode ?? "another program"}`}
        className="focus-visible:outline-brand-crimson rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-brand-ink min-w-0 font-bold break-words">
            {request.currentProgramCode ?? "Current program"} to{" "}
            {request.targetProgramCode ?? "target program"}
          </h3>
          <p className="text-brand-ink flex items-center gap-1.5 text-sm font-semibold">
            <StateIcon state={request.state} />
            <span>
              {SHIFT_STATE_LABELS[request.state]}
              {rejectedAt ? ` ${rejectedAt}` : ""}
            </span>
          </p>
        </div>
        <p className="text-brand-muted mt-1 text-sm">{SHIFT_STATE_STEPS[request.state]}</p>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-brand-muted inline">From: </dt>
            <dd className="text-brand-ink inline break-words">
              {programLabel(request.currentProgramCode, request.currentProgramName)}
            </dd>
          </div>
          <div>
            <dt className="text-brand-muted inline">To: </dt>
            <dd className="text-brand-ink inline break-words">
              {programLabel(request.targetProgramCode, request.targetProgramName)}
            </dd>
          </div>
          <div>
            <dt className="text-brand-muted inline">Filed: </dt>
            <dd className="text-brand-ink inline">
              <time dateTime={request.createdAt}>{formatShortDate(request.createdAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-brand-muted">Your reason</dt>
            <dd className="text-brand-ink mt-0.5 break-words">{request.reason}</dd>
          </div>
          {request.remarks && (
            <div>
              <dt className="text-brand-muted">Remarks</dt>
              <dd className="text-brand-ink mt-0.5 break-words">{request.remarks}</dd>
            </div>
          )}
        </dl>
      </article>
    </li>
  );
}
