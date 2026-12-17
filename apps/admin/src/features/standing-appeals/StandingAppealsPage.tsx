import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import type { AppealState, StandingAppeal, StandingDecision } from "@cbpupsis/shared/standing";
import { ModalDialog } from "@cbpupsis/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import {
  canDecideStandingAppeals,
  canReadStandingAppeals,
  standingAppealKeys,
  standingScopeLabel,
} from "./access";
import { standingAppealsDataSource, type StandingAppealsDataSource } from "./dataSource";

const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " bg-brand-maroon! text-white! hover:bg-brand-maroon-dark! border-brand-maroon";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";
const field =
  "border-brand-input-border focus-visible:outline-offset-0! min-h-28 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";

const STATE_LABELS: Record<AppealState, string> = {
  PENDING_REVIEW: "Pending review",
  GRANTED: "Granted",
  DENIED: "Denied",
};

const DECISION_COPY: Record<StandingDecision, { title: string; done: string }> = {
  GRANT: { title: "Grant appeal", done: "Appeal granted." },
  DENY: { title: "Deny appeal", done: "Appeal denied." },
};

const GIVE_A_REASON = "Give a reason.";

/** Icon beside each state; the state's name always sits next to it in text. */
function StateIcon({ state }: { state: AppealState }) {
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
  if (state === "GRANTED")
    return (
      <svg {...common} className={common.className + " text-brand-success"}>
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  if (state === "DENIED")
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

function studentLabel(appeal: StandingAppeal): string {
  return appeal.studentName ?? appeal.studentNumber ?? "Student";
}

function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

/**
 * US-ACAD-001: the admin "Standing appeals" page, one page for Chair, Dean, and Registrar. The
 * API decides which appeals each role sees; only the Dean grants or denies, always with remarks.
 */
export function StandingAppealsPage({
  dataSource = standingAppealsDataSource,
}: {
  dataSource?: StandingAppealsDataSource;
}) {
  const me = useMe();
  const client = useQueryClient();
  const position = me.data?.position;
  const allowed = me.isSuccess && canReadStandingAppeals(position);
  const dean = canDecideStandingAppeals(position);
  const key = standingAppealKeys.list(me.data?.id);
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
  const [deciding, setDeciding] = useState<{
    appeal: StandingAppeal;
    decision: StandingDecision;
  } | null>(null);
  const denied = forbidden || (me.isSuccess && !allowed) || isForbidden(list.error);

  function removeRow(appealId: string) {
    client.setQueryData<StandingAppeal[]>(key, (rows) =>
      rows?.filter((row) => row.appealId !== appealId),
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
              <li aria-current="page">Standing appeals</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Standing appeals</h1>
          {allowed && !denied && (
            <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
              {standingScopeLabel(position)}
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
          <section className={card + " space-y-4"} aria-label="Standing appeals list">
            <p role="status" className="text-sm empty:hidden">
              {notice}
            </p>
            {list.isPending ? (
              <p role="status">Loading standing appeals…</p>
            ) : list.isError ? (
              <div role="alert" className="text-sm">
                <p>We couldn&apos;t load the standing appeals. {errorMessage(list.error)}</p>
                <button
                  type="button"
                  className={button + " mt-3"}
                  onClick={() => void list.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : list.data.length === 0 ? (
              <p className="text-brand-muted py-6 text-sm">No standing appeals to show.</p>
            ) : (
              <div
                className="focus-visible:outline-brand-maroon overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
                role="region"
                aria-label="Standing appeals table"
                // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
                tabIndex={0}
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Standing appeals in your scope</caption>
                  <thead className="bg-brand-maroon text-white">
                    <tr>
                      {["Student", "Term", "Tier", "Reason", "State", "Remarks"].map((text) => (
                        <th scope="col" className="px-4 py-3 whitespace-nowrap" key={text}>
                          {text}
                        </th>
                      ))}
                      {dean && (
                        <th scope="col" className="px-4 py-3">
                          Decision
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {list.data.map((appeal) => (
                      <tr key={appeal.appealId} className="border-brand-border/25 border-b">
                        <th scope="row" className="px-4 py-4 align-top font-medium">
                          <p>{studentLabel(appeal)}</p>
                          {appeal.studentName && appeal.studentNumber && (
                            <p className="text-brand-muted mt-1 text-xs font-normal">
                              {appeal.studentNumber}
                            </p>
                          )}
                          {appeal.programCode && (
                            <p className="text-brand-muted mt-1 text-xs font-normal">
                              {appeal.programCode}
                            </p>
                          )}
                        </th>
                        <td className="px-4 py-4 align-top">{appeal.term}</td>
                        <td className="px-4 py-4 align-top">{appeal.currentStanding}</td>
                        <td className="max-w-xs px-4 py-4 align-top break-words">
                          {appeal.reason}
                        </td>
                        <td className="px-4 py-4 align-top">
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <StateIcon state={appeal.state} />
                            {STATE_LABELS[appeal.state]}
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
                        {dean && (
                          <td className="px-4 py-3 align-top">
                            {appeal.state === "PENDING_REVIEW" ? (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  className={primary}
                                  aria-label={`Grant appeal of ${studentLabel(appeal)}`}
                                  onClick={() => {
                                    setNotice(null);
                                    setDeciding({ appeal, decision: "GRANT" });
                                  }}
                                >
                                  Grant
                                </button>
                                <button
                                  type="button"
                                  className={button}
                                  aria-label={`Deny appeal of ${studentLabel(appeal)}`}
                                  onClick={() => {
                                    setNotice(null);
                                    setDeciding({ appeal, decision: "DENY" });
                                  }}
                                >
                                  Deny
                                </button>
                              </div>
                            ) : (
                              <span className="text-brand-muted">Decided</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {dean && !denied && deciding && (
          <DecisionDialog
            key={`${deciding.appeal.appealId}:${deciding.decision}`}
            appeal={deciding.appeal}
            decision={deciding.decision}
            dataSource={dataSource}
            onClose={() => setDeciding(null)}
            onDecided={(updated, decision) => {
              setDeciding(null);
              client.setQueryData<StandingAppeal[]>(key, (rows) =>
                rows?.map((row) => (row.appealId === updated.appealId ? updated : row)),
              );
              setNotice(DECISION_COPY[decision].done);
              void client.invalidateQueries({ queryKey: key });
            }}
            onAlreadyDecided={(appealId) => {
              setDeciding(null);
              setAlreadyDecided((ids) => new Set(ids).add(appealId));
              void list.refetch();
            }}
            onNotFound={(appealId) => {
              setDeciding(null);
              removeRow(appealId);
              setNotice("That appeal is no longer available to you, so it was removed.");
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
  appeal,
  decision,
  dataSource,
  onClose,
  onDecided,
  onAlreadyDecided,
  onNotFound,
  onForbidden,
}: {
  appeal: StandingAppeal;
  decision: StandingDecision;
  dataSource: StandingAppealsDataSource;
  onClose: () => void;
  onDecided: (appeal: StandingAppeal, decision: StandingDecision) => void;
  onAlreadyDecided: (appealId: string) => void;
  onNotFound: (appealId: string) => void;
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

  useEffect(() => {
    remarksRef.current?.focus();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    const text = remarks.trim();
    if (!text) {
      setRemarksError(GIVE_A_REASON);
      remarksRef.current?.focus();
      return;
    }
    running.current = true;
    setBusy(true);
    setError(null);
    setRemarksError(null);
    try {
      onDecided(await dataSource.decide(appeal.appealId, { decision, remarks: text }), decision);
    } catch (failure) {
      if (failure instanceof ApiError) {
        if (failure.status === 403) {
          onForbidden();
          return;
        }
        if (failure.code === "REQUEST_ALREADY_DECIDED") {
          onAlreadyDecided(appeal.appealId);
          return;
        }
        if (failure.code === "RESOURCE_NOT_FOUND" || failure.status === 404) {
          onNotFound(appeal.appealId);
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
        {studentLabel(appeal)}, {appeal.term}: {appeal.currentStanding}
      </p>
      <form noValidate onSubmit={(event) => void submit(event)} className="mt-4">
        <label htmlFor={`${ids}-remarks`} className="block text-sm font-medium">
          Remarks (required)
        </label>
        <textarea
          id={`${ids}-remarks`}
          ref={remarksRef}
          data-initial-focus
          className={field + " mt-2"}
          value={remarks}
          maxLength={2000}
          required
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
