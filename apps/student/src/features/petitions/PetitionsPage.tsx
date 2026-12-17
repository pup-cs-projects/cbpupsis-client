import { Link } from "@tanstack/react-router";
import { CheckCircle2, Clock, Inbox, Send, XCircle } from "lucide-react";
import { useId, useState } from "react";

import { errorMessage } from "@cbpupsis/shared/api";
import {
  PETITION_KIND_LABELS,
  PETITION_KINDS,
  PETITION_STATUS_LABELS,
  PETITION_STATUSES,
  petitionKindLabel,
  petitionStepLabel,
  type Petition,
  type PetitionStatus,
} from "@cbpupsis/shared/forms/petitions";

import "@cbpupsis/account/styles.css";
import { formatShortDate } from "../../lib/datetime";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { usePetitions } from "./usePetitions";

const CARD = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60";
const PRIMARY = `${BUTTON} bg-brand-crimson hover:bg-brand-crimson-dark text-white`;
const SECONDARY = `${BUTTON} border-brand-crimson text-brand-crimson hover:bg-brand-paper border bg-white`;
const INPUT =
  "border-brand-input-border text-brand-input-text min-h-11 w-full min-w-0 rounded-xl border bg-white px-3 py-2 text-base";
const LINK =
  "text-brand-crimson inline-flex min-h-11 items-center font-semibold underline underline-offset-2";
const PAGE_SIZE = 20;

function StatusIcon({ status }: { status: PetitionStatus }) {
  if (status === "APPROVED")
    return <CheckCircle2 aria-hidden="true" className="text-brand-success size-4 shrink-0" />;
  if (status === "REJECTED")
    return <XCircle aria-hidden="true" className="text-brand-crimson size-4 shrink-0" />;
  if (status === "SUBMITTED")
    return <Send aria-hidden="true" className="text-brand-ink size-4 shrink-0" />;
  return <Clock aria-hidden="true" className="text-brand-ink size-4 shrink-0" />;
}

/** AC-FORM-003.7: each item opens its own form. A kind with no form here yet gets no link. */
function FormLink({ petition }: { petition: Petition }) {
  const label = `Open the form for ${petition.subject}`;
  switch (petition.kind) {
    case "ADD_DROP":
      return (
        <Link to="/enrollment/add-drop" aria-label={label} className={LINK}>
          Open its form
        </Link>
      );
    case "OVERLOAD":
    case "WAIVER":
      return (
        <Link to="/enrollment" aria-label={label} className={LINK}>
          Open its form
        </Link>
      );
    case "GRADE_APPEAL":
      return (
        <Link
          to="/forms/grade-appeal"
          search={{ appealId: petition.id }}
          aria-label={label}
          className={LINK}
        >
          Open its form
        </Link>
      );
    case "STANDING_APPEAL":
      return (
        <Link to="/standing" aria-label={label} className={LINK}>
          Open its form
        </Link>
      );
    default:
      return null;
  }
}

/**
 * US-FORM-003: "My requests", every request and petition the student filed, newest first, with
 * its status, step, and remarks. Read only: each form files its own requests.
 */
export function PetitionsPage() {
  const ids = useId();
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState<PetitionStatus | "">("");
  const [offset, setOffset] = useState(0);
  const filtered = !!kind || !!status;
  const petitions = usePetitions({
    ...(kind ? { kind } : {}),
    ...(status ? { status } : {}),
    limit: PAGE_SIZE,
    offset,
  });
  const page = petitions.data;

  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <li>Forms &amp; Requests</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              My requests
            </li>
          </ol>
        </nav>

        <div>
          <h1 className="text-brand-crimson text-3xl font-bold tracking-tight sm:text-4xl">
            My Requests
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-600">
            Every request and petition you filed, newest first, with where it stands. To file a new
            one, open its form.
          </p>
        </div>

        <section aria-label="Filters" className={`${CARD} grid grid-cols-1 gap-4 sm:grid-cols-3`}>
          <div className="min-w-0">
            <label htmlFor={`${ids}-kind`} className="text-brand-ink block text-sm font-semibold">
              Kind
            </label>
            <select
              id={`${ids}-kind`}
              value={kind}
              onChange={(event) => {
                setKind(event.target.value);
                setOffset(0);
              }}
              className={`${INPUT} mt-1`}
            >
              <option value="">All kinds</option>
              {PETITION_KINDS.map((value) => (
                <option key={value} value={value}>
                  {PETITION_KIND_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor={`${ids}-status`} className="text-brand-ink block text-sm font-semibold">
              Status
            </label>
            <select
              id={`${ids}-status`}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as PetitionStatus | "");
                setOffset(0);
              }}
              className={`${INPUT} mt-1`}
            >
              <option value="">All statuses</option>
              {PETITION_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {PETITION_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              className={`${SECONDARY} w-full sm:w-auto`}
              disabled={!filtered}
              onClick={() => {
                setKind("");
                setStatus("");
                setOffset(0);
              }}
            >
              Clear filters
            </button>
          </div>
        </section>

        <section aria-labelledby={`${ids}-list`} className="space-y-4">
          <h2 id={`${ids}-list`} className="text-brand-ink text-xl font-bold">
            Requests
          </h2>
          {petitions.isPending ? (
            <p role="status" className={`${CARD} text-brand-muted text-sm`}>
              Loading your requests
            </p>
          ) : petitions.isError ? (
            <div className={`${CARD} text-center`}>
              <p role="alert" className="text-brand-ink font-semibold">
                We couldn&apos;t load your requests. {errorMessage(petitions.error)}
              </p>
              <button
                type="button"
                onClick={() => void petitions.refetch()}
                className={`${PRIMARY} mt-5`}
              >
                Retry
              </button>
            </div>
          ) : page && page.items.length === 0 ? (
            filtered ? (
              <p role="status" className={`${CARD} text-brand-muted text-sm`}>
                No requests match these filters. Clear the filters to see every request.
              </p>
            ) : (
              <div role="status" className={`${CARD} text-sm`}>
                <p className="text-brand-ink flex items-start gap-2 font-semibold">
                  <Inbox aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>You have not filed any requests yet.</span>
                </p>
                <p className="text-brand-muted mt-2">Start one from its form:</p>
                <ul className="mt-1 flex flex-col">
                  <li>
                    <Link to="/enrollment/add-drop" className={LINK}>
                      Add or drop courses
                    </Link>
                  </li>
                  <li>
                    <Link to="/forms/grade-appeal" className={LINK}>
                      Appeal a grade
                    </Link>
                  </li>
                  <li>
                    <Link to="/standing" className={LINK}>
                      Appeal your standing
                    </Link>
                  </li>
                </ul>
              </div>
            )
          ) : page ? (
            <>
              <ul className="space-y-4" aria-busy={petitions.isFetching}>
                {page.items.map((petition) => (
                  <PetitionItem key={`${petition.kind}:${petition.id}`} petition={petition} />
                ))}
              </ul>
              {page.total > PAGE_SIZE && (
                <nav
                  aria-label="Request pages"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <p className="text-brand-muted text-sm">
                    {offset + 1} to {Math.min(offset + page.items.length, page.total)} of{" "}
                    {page.total}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={SECONDARY}
                      disabled={offset === 0 || petitions.isFetching}
                      onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className={SECONDARY}
                      disabled={offset + PAGE_SIZE >= page.total || petitions.isFetching}
                      onClick={() => setOffset(offset + PAGE_SIZE)}
                    >
                      Next
                    </button>
                  </div>
                </nav>
              )}
            </>
          ) : null}
        </section>
      </div>
    </DashboardLayout>
  );
}

function PetitionItem({ petition }: { petition: Petition }) {
  const decided = petition.status === "APPROVED" || petition.status === "REJECTED";
  return (
    <li className={CARD}>
      <article aria-label={petition.subject}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-brand-muted text-xs font-semibold tracking-wide uppercase">
              {petitionKindLabel(petition.kind)}
            </p>
            <h3 className="text-brand-ink mt-1 font-bold break-words">{petition.subject}</h3>
          </div>
          <p className="text-brand-ink flex items-center gap-1.5 text-sm font-semibold">
            <StatusIcon status={petition.status} />
            <span>{PETITION_STATUS_LABELS[petition.status]}</span>
          </p>
        </div>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="text-brand-muted inline">Filed: </dt>
            <dd className="text-brand-ink inline">
              <time dateTime={petition.filedAt}>{formatShortDate(petition.filedAt)}</time>
            </dd>
          </div>
          {petition.step && !decided && (
            <div>
              <dt className="text-brand-muted inline">Step: </dt>
              <dd className="text-brand-ink inline">{petitionStepLabel(petition.step)}</dd>
            </div>
          )}
          {decided && petition.decidedAt && (
            <div>
              <dt className="text-brand-muted inline">Decided: </dt>
              <dd className="text-brand-ink inline">
                <time dateTime={petition.decidedAt}>{formatShortDate(petition.decidedAt)}</time>
              </dd>
            </div>
          )}
          {decided && (
            <div>
              <dt className="text-brand-muted">Remarks</dt>
              <dd className="text-brand-ink mt-0.5 break-words">
                {petition.remarks ?? "No remarks given."}
              </dd>
            </div>
          )}
        </dl>
        <FormLink petition={petition} />
      </article>
    </li>
  );
}
