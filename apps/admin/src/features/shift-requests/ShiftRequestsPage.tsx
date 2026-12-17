import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  rejectedStepLabel,
  SHIFT_STATE_LABELS,
  SHIFT_STATE_STEPS,
  type ShiftDecision,
  type ShiftRequest,
  type ShiftRequestState,
} from "@cbpupsis/shared/forms/shift-requests";
import { ModalDialog } from "@cbpupsis/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import {
  canDecideShiftRequests,
  canReadShiftRequests,
  shiftActionsFor,
  shiftRequestKeys,
  shiftScopeLabel,
} from "./access";
import { shiftRequestsDataSource, type ShiftRequestsDataSource } from "./dataSource";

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
  ShiftDecision,
  { button: string; title: string; done: string; help: string }
> = {
  RELEASE: {
    button: "Release",
    title: "Release request",
    done: "Request released to the target college.",
    help: "Releasing sends the request to the Dean of the target college.",
  },
  ACCEPT: {
    button: "Accept",
    title: "Accept request",
    done: "Request accepted. It now waits for the Registrar.",
    help: "Accepting sends the request to the Registrar to apply.",
  },
  APPLY: {
    button: "Apply",
    title: "Apply shift",
    done: "Shift applied. The program changes from the next term.",
    help: "Applying changes the student's program and curriculum from the next term.",
  },
  REJECT: {
    button: "Reject",
    title: "Reject request",
    done: "Request rejected.",
    help: "Rejecting ends the request. The student sees these remarks.",
  },
};

const GIVE_A_REASON = "Give a reason.";
const NOT_YOUR_STEP = "This request is not at your step.";

/** Icon beside each state; the state's name always sits next to it in text. */
function StateIcon({ state }: { state: ShiftRequestState }) {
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
  if (state === "APPLIED")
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

function studentLabel(request: ShiftRequest): string {
  return request.studentName ?? request.studentNumber ?? "Student";
}

function Program({ code, name }: { code: string | null; name: string | null }) {
  return (
    <>
      <p>{code ?? name ?? "Not on record"}</p>
      {code && name && <p className="text-brand-muted mt-1 text-xs">{name}</p>}
    </>
  );
}

function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

/**
 * US-FORM-004: the admin "Shift requests" page, one page for Chair, Dean, and Registrar. The API
 * decides which requests each role sees; each row shows only the step this admin may take.
 */
export function ShiftRequestsPage({
  dataSource = shiftRequestsDataSource,
}: {
  dataSource?: ShiftRequestsDataSource;
}) {
  const me = useMe();
  const client = useQueryClient();
  const position = me.data?.position;
  const allowed = me.isSuccess && canReadShiftRequests(position);
  const decider = canDecideShiftRequests(position);
  const key = shiftRequestKeys.list(me.data?.id);
  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => dataSource.list(signal),
    enabled: allowed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [rowNotes, setRowNotes] = useState<ReadonlyMap<string, string>>(new Map());
  const [deciding, setDeciding] = useState<{
    request: ShiftRequest;
    decision: ShiftDecision;
  } | null>(null);
  const denied = forbidden || (me.isSuccess && !allowed) || isForbidden(list.error);
  const admin = { position, collegeId: me.data?.collegeId };

  function noteRow(requestId: string, text: string) {
    setRowNotes((notes) => new Map(notes).set(requestId, text));
  }

  function removeRow(requestId: string) {
    client.setQueryData<ShiftRequest[]>(key, (rows) =>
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
              <li aria-current="page">Shift requests</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Shift requests</h1>
          {allowed && !denied && (
            <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
              {shiftScopeLabel(position)}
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
          <section className={card + " space-y-4"} aria-label="Shift requests list">
            <p role="status" className="text-sm empty:hidden">
              {notice}
            </p>
            {list.isPending ? (
              <p role="status">Loading shift requests…</p>
            ) : list.isError ? (
              <div role="alert" className="text-sm">
                <p>We couldn&apos;t load the shift requests. {errorMessage(list.error)}</p>
                <button
                  type="button"
                  className={button + " mt-3"}
                  onClick={() => void list.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : list.data.length === 0 ? (
              <p className="text-brand-muted py-6 text-sm">No shift requests to show.</p>
            ) : (
              <div
                className="focus-visible:outline-brand-maroon overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
                role="region"
                aria-label="Shift requests table"
                // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
                tabIndex={0}
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Shift requests in your scope</caption>
                  <thead className="bg-brand-maroon text-white">
                    <tr>
                      {[
                        "Student",
                        "Current program",
                        "Target program",
                        "Reason",
                        "Step",
                        "Filed",
                      ].map((text) => (
                        <th scope="col" className="px-4 py-3 whitespace-nowrap" key={text}>
                          {text}
                        </th>
                      ))}
                      {decider && (
                        <th scope="col" className="px-4 py-3">
                          Action
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.map((request) => {
                      const actions = shiftActionsFor(admin, request);
                      const rejectedAt =
                        request.state === "REJECTED"
                          ? rejectedStepLabel(request.rejectedStep)
                          : null;
                      const note = rowNotes.get(request.requestId);
                      return (
                        <tr key={request.requestId} className="border-brand-border/25 border-b">
                          <th scope="row" className="px-4 py-4 align-top font-medium">
                            <p>{studentLabel(request)}</p>
                            {request.studentName && request.studentNumber && (
                              <p className="text-brand-muted mt-1 text-xs font-normal">
                                {request.studentNumber}
                              </p>
                            )}
                          </th>
                          <td className="px-4 py-4 align-top">
                            <Program
                              code={request.currentProgramCode}
                              name={request.currentProgramName}
                            />
                          </td>
                          <td className="px-4 py-4 align-top">
                            <Program
                              code={request.targetProgramCode}
                              name={request.targetProgramName}
                            />
                          </td>
                          <td className="max-w-xs px-4 py-4 align-top break-words">
                            {request.reason}
                          </td>
                          <td className="min-w-48 px-4 py-4 align-top">
                            <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
                              <StateIcon state={request.state} />
                              {SHIFT_STATE_LABELS[request.state]}
                              {rejectedAt ? ` ${rejectedAt}` : ""}
                            </span>
                            <p className="text-brand-muted mt-1 text-xs">
                              {SHIFT_STATE_STEPS[request.state]}
                            </p>
                            {request.remarks && (
                              <p className="mt-1 text-xs break-words">Remarks: {request.remarks}</p>
                            )}
                            {note && (
                              <p className="text-brand-maroon mt-1 text-xs font-semibold">{note}</p>
                            )}
                          </td>
                          <td className="px-4 py-4 align-top whitespace-nowrap">
                            <time dateTime={request.createdAt}>{filedDate(request.createdAt)}</time>
                          </td>
                          {decider && (
                            <td className="px-4 py-3 align-top">
                              {actions.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                  {actions.map((decision) => (
                                    <button
                                      key={decision}
                                      type="button"
                                      className={decision === "REJECT" ? button : primary}
                                      aria-label={`${DECISION_COPY[decision].button} shift request of ${studentLabel(request)}`}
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
                                <span className="text-brand-muted">None at your step</span>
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

        {decider && !denied && deciding && (
          <DecisionDialog
            key={`${deciding.request.requestId}:${deciding.decision}`}
            request={deciding.request}
            decision={deciding.decision}
            dataSource={dataSource}
            onClose={() => setDeciding(null)}
            onDecided={(updated, decision) => {
              setDeciding(null);
              client.setQueryData<ShiftRequest[]>(key, (rows) =>
                rows?.map((row) => (row.requestId === updated.requestId ? updated : row)),
              );
              setNotice(DECISION_COPY[decision].done);
              void client.invalidateQueries({ queryKey: key });
            }}
            onReload={(requestId, text) => {
              setDeciding(null);
              noteRow(requestId, text);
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
  onReload,
  onNotFound,
  onForbidden,
}: {
  request: ShiftRequest;
  decision: ShiftDecision;
  dataSource: ShiftRequestsDataSource;
  onClose: () => void;
  onDecided: (request: ShiftRequest, decision: ShiftDecision) => void;
  onReload: (requestId: string, note: string) => void;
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
        if (failure.code === "APPROVAL_OUT_OF_ORDER") {
          onReload(request.requestId, NOT_YOUR_STEP);
          return;
        }
        if (failure.code === "REQUEST_ALREADY_DECIDED") {
          onReload(request.requestId, "Already decided.");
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
        {studentLabel(request)}: {request.currentProgramCode ?? "current program"} to{" "}
        {request.targetProgramCode ?? "target program"}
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
