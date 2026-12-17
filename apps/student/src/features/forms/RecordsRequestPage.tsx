import { AlertTriangle, CheckCircle2, Clock, Download, XCircle } from "lucide-react";
import { useId, useState, type FormEvent } from "react";

import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  RECORDS_PURPOSE_MAX,
  RECORDS_REQUEST_TYPES,
  RECORDS_STATE_LABELS,
  RECORDS_TYPE_LABELS,
  type NewRecordsRequest,
  type RecordsRequest,
  type RecordsRequestState,
  type RecordsRequestType,
} from "@cbpupsis/shared/forms/records-requests";
import { ModalDialog } from "@cbpupsis/ui";

import "@cbpupsis/account/styles.css";
import { formatShortDate } from "../../lib/datetime";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useDownloadRecord, useFileRecordsRequest, useRecordsRequests } from "./useRecordsRequests";

const CARD = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-brand-crimson hover:bg-brand-crimson-dark text-white`;
const SECONDARY = `${BUTTON} border-brand-crimson text-brand-crimson hover:bg-brand-paper border bg-white`;

const TYPE_HELP: Record<RecordsRequestType, string> = {
  TRANSCRIPT: "Your official grades, for transfer, employment, or further study.",
  HONORABLE_DISMISSAL:
    "For transferring to another school. Once it is issued, you can no longer enroll at PUP.",
};

const STATE_HELP: Record<RecordsRequestState, string> = {
  PENDING_CLEARANCE: "The Registrar issues it once you have no open holds.",
  ISSUED: "Issued. Download it below.",
  REJECTED: "The Registrar rejected this request.",
};

function StateIcon({ state }: { state: RecordsRequestState }) {
  if (state === "ISSUED")
    return <CheckCircle2 aria-hidden="true" className="text-brand-success size-4 shrink-0" />;
  if (state === "REJECTED")
    return <XCircle aria-hidden="true" className="text-brand-crimson size-4 shrink-0" />;
  return <Clock aria-hidden="true" className="text-brand-ink size-4 shrink-0" />;
}

/** US-FORM-005: the student requests a transcript or honorable dismissal and downloads it. */
export function RecordsRequestPage() {
  const requests = useRecordsRequests();

  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <li>Forms &amp; Requests</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              Request Records
            </li>
          </ol>
        </nav>

        <div>
          <h1 className="text-brand-crimson text-3xl font-bold tracking-tight sm:text-4xl">
            Request Records
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-600">
            Ask the Registrar for your official transcript or a Certificate of Honorable Dismissal.
            It is issued once you have no open holds, and you download it here.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">
            <RecordsRequestForm />
          </div>

          <div className="min-w-0 lg:col-span-7">
            <section aria-labelledby="records-requests-heading" className="space-y-4">
              <h2 id="records-requests-heading" className="text-brand-ink text-xl font-bold">
                My requests
              </h2>
              {requests.isPending && (
                <p role="status" className={`${CARD} text-brand-muted text-sm`}>
                  Loading your requests
                </p>
              )}
              {requests.isError && (
                <div className={`${CARD} text-center`}>
                  <p role="alert" className="text-brand-ink font-semibold">
                    We couldn&apos;t load your requests.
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
                  You have not requested any records.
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

function RecordsRequestForm() {
  const ids = useId();
  const file = useFileRecordsRequest();
  const [type, setType] = useState<RecordsRequestType | null>(null);
  const [typeError, setTypeError] = useState<string | null>(null);
  const [purpose, setPurpose] = useState("");
  const [purposeError, setPurposeError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<NewRecordsRequest | null>(null);
  const [filed, setFiled] = useState<RecordsRequest | null>(null);

  function send(input: NewRecordsRequest) {
    setFiled(null);
    file.mutate(input, {
      onSuccess: (request) => {
        setConfirming(null);
        setFiled(request);
        setType(null);
        setPurpose("");
      },
      onError: () => setConfirming(null),
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = purpose.trim();
    setTypeError(type ? null : "Choose the document you need.");
    setPurposeError(text ? null : "Say what the document is for.");
    if (!type || !text) return;
    const input = { type, purpose: text };
    // Honorable dismissal ends enrollment at PUP, so the student confirms it first (AC-FORM-005.4).
    if (type === "HONORABLE_DISMISSAL") setConfirming(input);
    else send(input);
  }

  return (
    <section aria-labelledby="records-form-heading" className={CARD}>
      <h2 id="records-form-heading" className="text-brand-ink text-xl font-bold">
        New request
      </h2>

      {filed && (
        <div role="status" className="text-brand-success mt-4 flex items-start gap-2 text-sm">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0">
            Request sent. State: {RECORDS_STATE_LABELS[filed.state]}. {STATE_HELP[filed.state]}
          </p>
        </div>
      )}

      <form noValidate aria-label="Request a record" onSubmit={submit} className="mt-4 space-y-3">
        <fieldset aria-describedby={`${ids}-type-error`} className="space-y-2">
          <legend className="text-brand-ink text-sm font-semibold">Document (required)</legend>
          {RECORDS_REQUEST_TYPES.map((option) => (
            <div
              key={option}
              className="border-brand-border/40 has-[:checked]:border-brand-crimson flex min-h-11 items-start gap-3 rounded-xl border p-3"
            >
              <input
                id={`${ids}-type-${option}`}
                type="radio"
                name={`${ids}-type`}
                value={option}
                checked={type === option}
                disabled={file.isPending}
                aria-describedby={`${ids}-type-${option}-help`}
                onChange={() => {
                  setType(option);
                  setTypeError(null);
                }}
                className="accent-brand-crimson mt-1 size-4 shrink-0 cursor-pointer"
              />
              <div className="min-w-0">
                <label
                  htmlFor={`${ids}-type-${option}`}
                  className="text-brand-ink block cursor-pointer text-sm font-semibold"
                >
                  {RECORDS_TYPE_LABELS[option]}
                </label>
                <p id={`${ids}-type-${option}-help`} className="text-brand-muted text-xs">
                  {TYPE_HELP[option]}
                </p>
              </div>
            </div>
          ))}
          <p
            id={`${ids}-type-error`}
            role={typeError ? "alert" : undefined}
            className="text-sm text-red-700"
          >
            {typeError}
          </p>
        </fieldset>

        <label htmlFor={`${ids}-purpose`} className="text-brand-ink block text-sm font-semibold">
          Purpose (required)
        </label>
        <textarea
          id={`${ids}-purpose`}
          value={purpose}
          maxLength={RECORDS_PURPOSE_MAX}
          required
          aria-invalid={!!purposeError}
          aria-describedby={`${ids}-purpose-help ${ids}-purpose-error`}
          disabled={file.isPending}
          onChange={(event) => {
            setPurpose(event.target.value);
            setPurposeError(null);
          }}
          className="border-brand-input-border text-brand-input-text min-h-24 w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-base"
        />
        <p id={`${ids}-purpose-help`} className="text-brand-muted text-xs">
          For example, a graduate school application. At most {RECORDS_PURPOSE_MAX} characters.
        </p>
        <p
          id={`${ids}-purpose-error`}
          role={purposeError ? "alert" : undefined}
          className="text-sm text-red-700"
        >
          {purposeError}
        </p>

        {file.isError && !confirming && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-700">
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 break-words">
              We couldn&apos;t send your request. {errorMessage(file.error)}
            </span>
          </p>
        )}

        <button type="submit" className={`${PRIMARY} w-full sm:w-auto`} disabled={file.isPending}>
          {file.isPending && !confirming ? "Sending request…" : "Send request"}
        </button>
      </form>

      {confirming && (
        <ModalDialog
          open
          title="Request honorable dismissal?"
          busy={file.isPending}
          onClose={() => setConfirming(null)}
        >
          <p className="mt-3 text-sm leading-relaxed">
            A Certificate of Honorable Dismissal ends your enrollment at PUP. Once it is issued, you
            can no longer enroll here. Request it only if you are transferring to another school.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              className={SECONDARY}
              disabled={file.isPending}
              onClick={() => setConfirming(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              data-initial-focus
              className={PRIMARY}
              disabled={file.isPending}
              onClick={() => send(confirming)}
            >
              {file.isPending ? "Sending request…" : "Yes, request it"}
            </button>
          </div>
        </ModalDialog>
      )}
    </section>
  );
}

function downloadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === "RECORDS_DOCUMENT_NOT_ISSUED")
    return "This document is not issued yet.";
  return `We couldn't download the document. ${errorMessage(error)}`;
}

function RequestItem({ request }: { request: RecordsRequest }) {
  const download = useDownloadRecord(request);
  const label = RECORDS_TYPE_LABELS[request.type];
  const filedOn = formatShortDate(request.createdAt);
  return (
    <li className={CARD}>
      <article aria-label={`${label}, filed ${filedOn}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="text-brand-ink min-w-0 font-bold break-words">{label}</h3>
          <p className="text-brand-ink flex items-center gap-1.5 text-sm font-semibold">
            <StateIcon state={request.state} />
            <span>{RECORDS_STATE_LABELS[request.state]}</span>
          </p>
        </div>
        <p className="text-brand-muted mt-1 text-sm">{STATE_HELP[request.state]}</p>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-brand-muted inline">Filed: </dt>
            <dd className="text-brand-ink inline">
              <time dateTime={request.createdAt}>{filedOn}</time>
            </dd>
          </div>
          {request.issuedAt && (
            <div>
              <dt className="text-brand-muted inline">Issued: </dt>
              <dd className="text-brand-ink inline">
                <time dateTime={request.issuedAt}>{formatShortDate(request.issuedAt)}</time>
              </dd>
            </div>
          )}
          <div>
            <dt className="text-brand-muted">Purpose</dt>
            <dd className="text-brand-ink mt-0.5 break-words">{request.purpose}</dd>
          </div>
          {request.verificationCode && (
            <div>
              <dt className="text-brand-muted">Verification code</dt>
              <dd className="text-brand-ink mt-0.5 font-mono text-xs break-all">
                {request.verificationCode}
              </dd>
            </div>
          )}
          {request.state === "REJECTED" && (
            <div>
              <dt className="text-brand-muted">Registrar&apos;s remarks</dt>
              <dd className="text-brand-ink mt-0.5 break-words">
                {request.remarks ?? "No remarks given."}
              </dd>
            </div>
          )}
        </dl>
        {request.state === "ISSUED" && (
          <div className="mt-4">
            <button
              type="button"
              className={SECONDARY}
              disabled={download.isPending}
              aria-busy={download.isPending}
              aria-label={`Download ${label}, filed ${filedOn}`}
              onClick={() => download.mutate()}
            >
              <Download aria-hidden="true" className="size-4 shrink-0" />
              {download.isPending ? "Downloading…" : "Download"}
            </button>
            {download.isError && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {downloadErrorMessage(download.error)}
              </p>
            )}
          </div>
        )}
      </article>
    </li>
  );
}
