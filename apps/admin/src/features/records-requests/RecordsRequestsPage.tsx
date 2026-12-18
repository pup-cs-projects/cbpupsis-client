import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  holdLabel,
  holdsFromDetails,
  RECORDS_STATE_LABELS,
  RECORDS_TYPE_LABELS,
  type AdminRecordsRequest,
  type FormHold,
  type RecordsDecision,
  type RecordsRequestState,
} from "@cbpupsis/shared/forms/records-requests";
import { ModalDialog } from "@cbpupsis/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import {
  canIssueRecords,
  canReadRecordsRequests,
  recordsRequestKeys,
  recordsScopeLabel,
} from "./access";
import { recordsRequestsDataSource, type RecordsRequestsDataSource } from "./dataSource";

const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " bg-brand-maroon! text-white! hover:bg-brand-maroon-dark! border-brand-maroon";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";
const field =
  "border-brand-input-border focus-visible:outline-offset-0! min-h-28 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";

const filedDate = (value: string) =>
  new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(
    new Date(value),
  );

const DECISION_COPY: Record<
  RecordsDecision,
  { button: string; title: string; done: string; help: string }
> = {
  ISSUE: {
    button: "Issue",
    title: "Issue document",
    done: "Document issued. The student can download it now.",
    help: "Issuing makes the PDF with its verification code. It is refused while the student has an open hold.",
  },
  REJECT: {
    button: "Reject",
    title: "Reject request",
    done: "Request rejected.",
    help: "The student sees these remarks with the rejection.",
  },
};

const GIVE_A_REASON = "Give a reason.";

/** Icon beside each state; the state's name always sits next to it in text. */
function StateIcon({ state }: { state: RecordsRequestState }) {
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
  if (state === "ISSUED")
    return (
      <svg {...common} className={common.className + " text-brand-success"}>
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  if (state === "REJECTED")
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

function studentLabel(request: AdminRecordsRequest): string {
  return request.studentName ?? request.studentNumber ?? "Student";
}

function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

/** The open holds that blocked issuing, shown in the row (AC-FORM-005.2). */
function OpenHolds({ holds }: { holds: FormHold[] }) {
  return (
    <div role="alert" className="text-brand-maroon mt-2 text-xs">
      <p className="font-semibold">Not cleared. Open holds:</p>
      {holds.length > 0 ? (
        <ul className="mt-1 list-disc space-y-0.5 pl-4 break-words">
          {holds.map((hold, index) => (
            <li key={`${hold.office}-${index}`}>{holdLabel(hold)}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1">The student still has an open hold.</p>
      )}
    </div>
  );
}

/**
 * US-FORM-005: the admin "Records requests" page, one page for Chair, Dean, and Registrar. The
 * API decides which requests each role sees; only the Registrar issues or rejects.
 */
export function RecordsRequestsPage({
  dataSource = recordsRequestsDataSource,
}: {
  dataSource?: RecordsRequestsDataSource;
}) {
  const me = useMe();
  const client = useQueryClient();
  const position = me.data?.position;
  const allowed = me.isSuccess && canReadRecordsRequests(position);
  const registrar = canIssueRecords(position);
  const key = recordsRequestKeys.list(me.data?.id);
  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => dataSource.list(signal),
    enabled: allowed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [alreadyDecided, setAlreadyDecided] = useState<ReadonlySet<string>>(new Set());
  const [blocked, setBlocked] = useState<ReadonlyMap<string, FormHold[]>>(new Map());
  const [deciding, setDeciding] = useState<{
    request: AdminRecordsRequest;
    decision: RecordsDecision;
  } | null>(null);
  const denied = forbidden || (me.isSuccess && !allowed) || isForbidden(list.error);

  function removeRow(requestId: string) {
    client.setQueryData<AdminRecordsRequest[]>(key, (rows) =>
      rows?.filter((row) => row.requestId !== requestId),
    );
  }

  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <header>
          <nav aria-label="Breadcrumb">
            <ol className="text-brand-muted flex flex-wrap gap-1 text-sm">
              <li>
                <Link to="/dashboard" className="hover:underline">
                  Dashboard
                </Link>
                <span aria-hidden="true"> / </span>
              </li>
              <li>
                Academics
                <span aria-hidden="true"> / </span>
              </li>
              <li aria-current="page">Records requests</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Records requests</h1>
          {allowed && !denied && (
            <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
              {recordsScopeLabel(position)}
            </p>
          )}
        </header>

        {me.isPending ? (
          <p role="status">Checking access…</p>
        ) : me.isError ? (
          <div role="alert" className={card}>
            <p>{errorMessage(me.error)}</p>
            <button type="button" className={button + " mt-4"} onClick={() => void me.refetch()}>
              Retry
            </button>
          </div>
        ) : denied ? (
          <section className={card} aria-label="Access">
            <p role="alert">This page is not available to your role.</p>
            <Link to="/dashboard" className={button + " mt-4"}>
              Back to dashboard
            </Link>
          </section>
        ) : (
          <section className={card + " space-y-4"} aria-label="Records requests list">
            <p role="status" className="text-sm empty:hidden">
              {notice}
            </p>
            {list.isPending ? (
              <p role="status">Loading records requests…</p>
            ) : list.isError ? (
              <div role="alert" className="text-sm">
                <p>We couldn&apos;t load the records requests. {errorMessage(list.error)}</p>
                <button
                  type="button"
                  className={button + " mt-3"}
                  onClick={() => void list.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : list.data.length === 0 ? (
              <p className="text-brand-muted py-6 text-sm">No records requests to show.</p>
            ) : (
              <div
                className="focus-visible:outline-brand-maroon overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
                role="region"
                aria-label="Records requests table"
                // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
                tabIndex={0}
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Records requests in your scope</caption>
                  <thead className="bg-brand-maroon text-white">
                    <tr>
                      {["Student", "Document", "Purpose", "State", "Filed", "Remarks"].map(
                        (text) => (
                          <th scope="col" className="px-4 py-3 whitespace-nowrap" key={text}>
                            {text}
                          </th>
                        ),
                      )}
                      {registrar && (
                        <th scope="col" className="px-4 py-3">
                          Decision
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.map((request) => {
                      const holds = blocked.get(request.requestId);
                      return (
                        <tr key={request.requestId} className="border-brand-border/25 border-b">
                          <th scope="row" className="px-4 py-4 align-top font-medium">
                            <p>{studentLabel(request)}</p>
                            {request.studentName && request.studentNumber && (
                              <p className="text-brand-muted mt-1 text-xs font-normal">
                                {request.studentNumber}
                              </p>
                            )}
                            {request.programCode && (
                              <p className="text-brand-muted mt-1 text-xs font-normal">
                                {request.programCode}
                              </p>
                            )}
                          </th>
                          <td className="px-4 py-4 align-top">
                            {RECORDS_TYPE_LABELS[request.type]}
                          </td>
                          <td className="max-w-xs px-4 py-4 align-top break-words">
                            {request.purpose}
                          </td>
                          <td className="min-w-40 px-4 py-4 align-top">
                            <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
                              <StateIcon state={request.state} />
                              {RECORDS_STATE_LABELS[request.state]}
                            </span>
                            {alreadyDecided.has(request.requestId) && (
                              <p className="text-brand-maroon mt-1 text-xs font-semibold">
                                Already decided.
                              </p>
                            )}
                            {holds && request.state === "PENDING_CLEARANCE" && (
                              <OpenHolds holds={holds} />
                            )}
                          </td>
                          <td className="px-4 py-4 align-top whitespace-nowrap">
                            <time dateTime={request.createdAt}>{filedDate(request.createdAt)}</time>
                          </td>
                          <td className="max-w-xs px-4 py-4 align-top break-words">
                            {request.remarks ?? <span className="text-brand-muted">None</span>}
                          </td>
                          {registrar && (
                            <td className="px-4 py-3 align-top">
                              {request.state === "PENDING_CLEARANCE" ? (
                                <div className="flex flex-wrap gap-2">
                                  {(["ISSUE", "REJECT"] as const).map((decision) => (
                                    <button
                                      key={decision}
                                      type="button"
                                      className={decision === "ISSUE" ? primary : button}
                                      aria-label={`${DECISION_COPY[decision].button} records request of ${studentLabel(request)}`}
                                      onClick={() => {
                                        setNotice(null);
                                        setDeciding({ request, decision });
                                      }}
                                    >
                                      {DECISION_COPY[decision].button}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-brand-muted">Decided</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {registrar && !denied && deciding && (
          <DecisionDialog
            key={`${deciding.request.requestId}:${deciding.decision}`}
            request={deciding.request}
            decision={deciding.decision}
            dataSource={dataSource}
            onClose={() => setDeciding(null)}
            onDecided={(updated, decision) => {
              setDeciding(null);
              client.setQueryData<AdminRecordsRequest[]>(key, (rows) =>
                rows?.map((row) => (row.requestId === updated.requestId ? updated : row)),
              );
              setNotice(DECISION_COPY[decision].done);
              void client.invalidateQueries({ queryKey: key });
            }}
            onBlocked={(requestId, holds) => {
              setDeciding(null);
              setBlocked((map) => new Map(map).set(requestId, holds));
              setNotice("Not issued: the student still has open holds.");
            }}
            onAlreadyDecided={(requestId) => {
              setDeciding(null);
              setAlreadyDecided((ids) => new Set(ids).add(requestId));
              void list.refetch();
            }}
            onNotFound={(requestId) => {
              setDeciding(null);
              removeRow(requestId);
              setNotice("That request is no longer available to you, so it was removed.");
            }}
            onForbidden={() => {
              setDeciding(null);
              setForbidden(true);
            }}
          />
        )}
      </div>
    </DashboardLayout>
  );
}

function DecisionDialog({
  request,
  decision,
  dataSource,
  onClose,
  onDecided,
  onBlocked,
  onAlreadyDecided,
  onNotFound,
  onForbidden,
}: {
  request: AdminRecordsRequest;
  decision: RecordsDecision;
  dataSource: RecordsRequestsDataSource;
  onClose: () => void;
  onDecided: (request: AdminRecordsRequest, decision: RecordsDecision) => void;
  onBlocked: (requestId: string, holds: FormHold[]) => void;
  onAlreadyDecided: (requestId: string) => void;
  onNotFound: (requestId: string) => void;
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

  useEffect(() => {
    remarksRef.current?.focus();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    const text = remarks.trim();
    if (required && !text) {
      setRemarksError(GIVE_A_REASON);
      remarksRef.current?.focus();
      return;
    }
    running.current = true;
    setBusy(true);
    setError(null);
    setRemarksError(null);
    try {
      onDecided(
        await dataSource.decide(request.requestId, {
          decision,
          ...(text ? { remarks: text } : {}),
        }),
        decision,
      );
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.status === 403) {
          onForbidden();
          return;
        }
        if (failure.code === "RECORDS_CLEARANCE_INCOMPLETE") {
          onBlocked(request.requestId, holdsFromDetails(failure.details));
          return;
        }
        if (failure.code === "REQUEST_ALREADY_DECIDED") {
          onAlreadyDecided(request.requestId);
          return;
        }
        if (failure.code === "RESOURCE_NOT_FOUND" || failure.status === 404) {
          onNotFound(request.requestId);
          return;
        }
        if (failure.code === "DECISION_REMARKS_REQUIRED") {
          setRemarksError(GIVE_A_REASON);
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
        {studentLabel(request)}: {RECORDS_TYPE_LABELS[request.type]}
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
          maxLength={2000}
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
          {copy.help}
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
            {busy ? "Saving…" : copy.title}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
