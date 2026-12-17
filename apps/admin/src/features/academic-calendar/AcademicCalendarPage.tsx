import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  calendarFieldErrors,
  calendarFieldLabel,
  formatCalendarDate,
  formatCalendarRange,
  PERIOD_CLOSED_MESSAGE,
  PERIOD_LABELS,
  type CalendarPeriod,
  type TermCalendar,
} from "@cbpupsis/shared/calendar";
import { ModalDialog } from "@cbpupsis/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useRef, useState, type FormEvent } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import { calendarKeys, canEditCalendar, canReadCalendar } from "./access";
import { calendarDataSource, type CalendarDataSource } from "./dataSource";
import {
  draftErrors,
  draftFrom,
  emptyDraft,
  inputFrom,
  manilaToday,
  openPeriods,
  type Draft,
} from "./draft";

const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " bg-brand-maroon! text-white! hover:bg-brand-maroon-dark! border-brand-maroon";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";
const input =
  "border-brand-input-border focus-visible:outline-offset-0! min-h-11 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";
const NEW_TERM = "new";
const SEMESTERS = ["FIRST", "SECOND", "SUMMER"];

function Field({
  label,
  value,
  onChange,
  error,
  type = "date",
  disabled,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: "date" | "text";
  disabled?: boolean;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={input + " mt-1"}
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
          {`Error: ${error}`}
        </p>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-brand-border/25 border-b py-3 sm:grid sm:grid-cols-[14rem_1fr] sm:gap-4">
      <dt className="text-brand-muted text-sm">{label}</dt>
      <dd className="mt-1 text-sm sm:mt-0">{children}</dd>
    </div>
  );
}

/** The dates of one term as a list, for everyone who may read but not edit. */
function TermSummary({ term }: { term: TermCalendar }) {
  return (
    <dl aria-label={`${term.academicYear} ${term.semester} dates`}>
      <Row label="Term">{formatCalendarRange(term.termStart, term.termEnd)}</Row>
      {term.finalExamsStart && (
        <Row label="Final exams start">{formatCalendarDate(term.finalExamsStart)}</Row>
      )}
      {term.enrollmentPeriods.map((period) => (
        <Row key={period.type} label={PERIOD_LABELS[period.type]}>
          {formatCalendarRange(period.start, period.end)}
          {period.isOpen && <span className="ml-2 font-semibold">(Open now)</span>}
        </Row>
      ))}
      {term.addDropDeadline && (
        <Row label="Add and drop deadline">{formatCalendarDate(term.addDropDeadline)}</Row>
      )}
      {term.gradeSubmissionDeadline && (
        <Row label="Grade submission deadline">
          {formatCalendarDate(term.gradeSubmissionDeadline)}
        </Row>
      )}
      <Row label="Holidays">
        {term.holidays.length ? (
          <ul className="space-y-1">
            {term.holidays.map((holiday) => (
              <li key={`${holiday.name}-${holiday.start}`}>
                {holiday.name}: {formatCalendarRange(holiday.start, holiday.end)}
              </li>
            ))}
          </ul>
        ) : (
          "None"
        )}
      </Row>
    </dl>
  );
}

/**
 * US-ACAD-003: one admin "Academic calendar" page for Chair, Dean, and Registrar. Every one of
 * them reads every term; only the Registrar sees the form, Save, and Extend.
 */
export function AcademicCalendarPage({
  dataSource = calendarDataSource,
}: {
  dataSource?: CalendarDataSource;
}) {
  const me = useMe();
  const client = useQueryClient();
  const position = me.data?.position;
  const allowed = me.isSuccess && canReadCalendar(position);
  const editor = canEditCalendar(position);
  const key = calendarKeys.list(me.data?.id);
  const list = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => dataSource.list(signal),
    enabled: allowed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [picked, setPicked] = useState<string>();
  const [forbidden, setForbidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [extending, setExtending] = useState<{ period: CalendarPeriod; end: string } | null>(null);
  const denied =
    forbidden ||
    (me.isSuccess && !allowed) ||
    (list.error instanceof ApiError && list.error.status === 403);
  const terms = list.data ?? [];
  const selectedId =
    picked === NEW_TERM && editor
      ? NEW_TERM
      : ((terms.find((t) => t.termId === picked) ?? terms.find((t) => t.isCurrent) ?? terms[0])
          ?.termId ?? (editor ? NEW_TERM : undefined));
  const term = terms.find((t) => t.termId === selectedId);

  function saved(updated: TermCalendar, message: string) {
    client.setQueryData<TermCalendar[]>(key, (rows = []) => {
      const others = rows.filter((row) => row.termId !== updated.termId);
      return [
        updated,
        ...others.map((row) => (updated.isCurrent ? { ...row, isCurrent: false } : row)),
      ];
    });
    void client.invalidateQueries({ queryKey: key });
    setPicked(updated.termId);
    setNotice(message);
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
              <li aria-current="page">Academic calendar</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Academic calendar</h1>
          {allowed && !denied && (
            <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
              {editor
                ? "Set each term's dates and extend an open period. All dates are Philippine time."
                : "Term dates, enrollment periods, and holidays. You can read them only. All dates are Philippine time."}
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
          <section className={card + " space-y-5"} aria-label="Academic calendar">
            <p role="status" className="text-sm empty:hidden">
              {notice}
            </p>
            {list.isPending ? (
              <p role="status">Loading the academic calendar…</p>
            ) : list.isError ? (
              <div role="alert" className="text-sm">
                <p>We couldn&apos;t load the academic calendar. {errorMessage(list.error)}</p>
                <button
                  type="button"
                  className={button + " mt-3"}
                  onClick={() => void list.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
                {(terms.length > 0 || editor) && (
                  <div className="max-w-sm">
                    <label htmlFor="calendar-term" className="block text-sm font-medium">
                      Term
                    </label>
                    <select
                      id="calendar-term"
                      className={input + " mt-1"}
                      value={selectedId ?? ""}
                      onChange={(event) => {
                        setPicked(event.target.value);
                        setNotice(null);
                      }}
                    >
                      {terms.map((t) => (
                        <option key={t.termId} value={t.termId}>
                          {t.academicYear} {t.semester}
                          {t.isCurrent ? " (current)" : ""}
                        </option>
                      ))}
                      {editor && <option value={NEW_TERM}>New term</option>}
                    </select>
                  </div>
                )}
                {!term && !editor && (
                  <p className="text-brand-muted py-6 text-sm">
                    No terms are on the academic calendar yet.
                  </p>
                )}
                {term && !editor && <TermSummary term={term} />}
                {editor && selectedId && (
                  <TermForm
                    key={selectedId}
                    term={term}
                    dataSource={dataSource}
                    onSaved={saved}
                    onForbidden={() => setForbidden(true)}
                    onExtend={(period, end) => {
                      setNotice(null);
                      setExtending({ period, end });
                    }}
                  />
                )}
              </>
            )}
          </section>
        )}

        {editor && !denied && term && extending && (
          <ExtendDialog
            key={extending.period}
            term={term}
            target={extending}
            dataSource={dataSource}
            onClose={() => setExtending(null)}
            onExtended={(updated) => {
              setExtending(null);
              saved(updated, `${PERIOD_LABELS[extending.period]} extended.`);
            }}
            onForbidden={() => {
              setExtending(null);
              setForbidden(true);
            }}
          />
        )}
      </div>
    </DashboardLayout>
  );
}

function failureMessage(failure: unknown): string {
  if (failure instanceof ApiError && failure.code === "CALENDAR_PERIOD_CLOSED")
    return PERIOD_CLOSED_MESSAGE;
  if (failure instanceof ApiError && failure.code === "CALENDAR_TERM_ALREADY_EXISTS")
    return "That academic year and semester already exist. Pick that term from the list to edit it.";
  return errorMessage(failure);
}

function TermForm({
  term,
  dataSource,
  onSaved,
  onForbidden,
  onExtend,
}: {
  term: TermCalendar | undefined;
  dataSource: CalendarDataSource;
  onSaved: (term: TermCalendar, message: string) => void;
  onForbidden: () => void;
  onExtend: (period: CalendarPeriod, end: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => (term ? draftFrom(term) : emptyDraft()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
  };
  const clear = (name: string) =>
    setErrors((current) => (name in current ? { ...current, [name]: "" } : current));
  const date = (name: string, label: string, value: string, write: (value: string) => void) => (
    <Field
      label={label}
      value={value}
      error={errors[name]}
      onChange={(next) => {
        write(next);
        clear(name);
      }}
    />
  );
  const setPeriod = (type: "EARLY" | "REGULAR" | "LATE", edge: "start" | "end", value: string) =>
    set({ periods: { ...draft.periods, [type]: { ...draft.periods[type], [edge]: value } } });
  const setHoliday = (index: number, patch: Partial<Draft["holidays"][number]>) =>
    set({ holidays: draft.holidays.map((h, i) => (i === index ? { ...h, ...patch } : h)) });
  const semesters = SEMESTERS.includes(draft.semester) ? SEMESTERS : [draft.semester, ...SEMESTERS];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    const found = draftErrors(draft);
    setErrors(found);
    setError(null);
    if (Object.keys(found).length) {
      setError("Fix the highlighted fields, then save again.");
      return;
    }
    running.current = true;
    setBusy(true);
    try {
      const body = inputFrom(draft);
      const result = term
        ? await dataSource.update(term.termId, body)
        : await dataSource.create(body);
      onSaved(result, "Calendar saved.");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 403) {
        onForbidden();
        return;
      }
      const fields = calendarFieldErrors(failure);
      setErrors(fields);
      setError(
        Object.keys(fields).length
          ? "Fix the highlighted fields, then save again."
          : failureMessage(failure),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const open = term ? openPeriods(term, manilaToday()) : [];
  const group = "border-brand-border/25 min-w-0 rounded-xl border p-4";
  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-6">
      <fieldset className={group + " grid gap-4 sm:grid-cols-2"} disabled={busy}>
        <legend className="px-1 text-sm font-semibold">Term</legend>
        <Field
          type="text"
          label="Academic year"
          value={draft.academicYear}
          maxLength={20}
          error={errors.academicYear}
          onChange={(v) => {
            set({ academicYear: v });
            clear("academicYear");
          }}
        />
        <div>
          <label htmlFor="calendar-semester" className="block text-sm font-medium">
            Semester
          </label>
          <select
            id="calendar-semester"
            className={input + " mt-1"}
            value={draft.semester}
            onChange={(event) => set({ semester: event.target.value })}
          >
            {semesters.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        {date("termStart", "Term start", draft.termStart, (v) => set({ termStart: v }))}
        {date("termEnd", "Term end", draft.termEnd, (v) => set({ termEnd: v }))}
        {date("finalExamsStart", "Final exams start", draft.finalExamsStart, (v) =>
          set({ finalExamsStart: v }),
        )}
        <label className="flex min-h-11 items-center gap-2 self-end text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={draft.isCurrent}
            onChange={(event) => set({ isCurrent: event.target.checked })}
          />
          Make this the current term
        </label>
      </fieldset>

      <fieldset className={group + " space-y-4"} disabled={busy}>
        <legend className="px-1 text-sm font-semibold">Enrollment periods</legend>
        {(["EARLY", "REGULAR", "LATE"] as const).map((type) => (
          <div key={type} className="grid gap-4 sm:grid-cols-2">
            {date(
              `enrollmentPeriods.${type}.start`,
              `${PERIOD_LABELS[type]} start${type === "REGULAR" ? "" : " (optional)"}`,
              draft.periods[type].start,
              (v) => setPeriod(type, "start", v),
            )}
            {date(
              `enrollmentPeriods.${type}.end`,
              `${PERIOD_LABELS[type]} end${type === "REGULAR" ? "" : " (optional)"}`,
              draft.periods[type].end,
              (v) => setPeriod(type, "end", v),
            )}
          </div>
        ))}
      </fieldset>

      <fieldset className={group + " grid gap-4 sm:grid-cols-2"} disabled={busy}>
        <legend className="px-1 text-sm font-semibold">Deadlines</legend>
        {date("addDropDeadline", "Add and drop deadline", draft.addDropDeadline, (v) =>
          set({ addDropDeadline: v }),
        )}
        {date(
          "gradeSubmissionDeadline",
          "Grade submission deadline",
          draft.gradeSubmissionDeadline,
          (v) => set({ gradeSubmissionDeadline: v }),
        )}
      </fieldset>

      <fieldset className={group + " space-y-4"} disabled={busy}>
        <legend className="px-1 text-sm font-semibold">Holidays</legend>
        {draft.holidays.length === 0 && (
          <p className="text-brand-muted text-sm">No holidays added.</p>
        )}
        {draft.holidays.map((holiday, index) => (
          <div key={index} className="grid gap-4 sm:grid-cols-3">
            <Field
              type="text"
              label={`Holiday ${index + 1} name`}
              value={holiday.name}
              maxLength={255}
              error={errors[`holidays[${index}].name`]}
              onChange={(v) => {
                setHoliday(index, { name: v });
                clear(`holidays[${index}].name`);
              }}
            />
            {date(`holidays[${index}].start`, `Holiday ${index + 1} start`, holiday.start, (v) =>
              setHoliday(index, { start: v }),
            )}
            {date(
              `holidays[${index}].end`,
              `Holiday ${index + 1} end (optional)`,
              holiday.end,
              (v) => setHoliday(index, { end: v }),
            )}
            <button
              type="button"
              className={button + " sm:col-span-3 sm:justify-self-start"}
              aria-label={`Remove holiday ${index + 1}`}
              onClick={() => set({ holidays: draft.holidays.filter((_, i) => i !== index) })}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className={button}
          onClick={() => set({ holidays: [...draft.holidays, { name: "", start: "", end: "" }] })}
        >
          Add holiday
        </button>
      </fieldset>

      {error && (
        <p role="alert" className="text-brand-maroon text-sm">
          {error}
        </p>
      )}
      <button type="submit" className={primary} disabled={busy}>
        {busy ? "Saving…" : "Save"}
      </button>

      {term && (
        <section aria-label="Open periods" className={group}>
          <h2 className="text-sm font-semibold">Extend an open period</h2>
          {open.length === 0 ? (
            <p className="text-brand-muted mt-2 text-sm">No period is open to extend.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {open.map(({ period, end }) => (
                <li key={period} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm">
                    {PERIOD_LABELS[period]}, ends {formatCalendarDate(end)}
                  </span>
                  <button
                    type="button"
                    className={button}
                    aria-label={`Extend ${PERIOD_LABELS[period]}`}
                    onClick={() => onExtend(period, end)}
                  >
                    Extend
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </form>
  );
}

function ExtendDialog({
  term,
  target,
  dataSource,
  onClose,
  onExtended,
  onForbidden,
}: {
  term: TermCalendar;
  target: { period: CalendarPeriod; end: string };
  dataSource: CalendarDataSource;
  onClose: () => void;
  onExtended: (term: TermCalendar) => void;
  onForbidden: () => void;
}) {
  const ids = useId();
  const [newEnd, setNewEnd] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    const found: Record<string, string> = {};
    if (!newEnd) found.newEnd = "Enter the new end date.";
    if (!reason.trim()) found.reason = "Enter the reason for the extension.";
    setErrors(found);
    setError(null);
    if (Object.keys(found).length) return;
    running.current = true;
    setBusy(true);
    try {
      onExtended(
        await dataSource.extend(term.termId, {
          period: target.period,
          newEnd,
          reason: reason.trim(),
        }),
      );
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 403) {
        onForbidden();
        return;
      }
      const fields = calendarFieldErrors(failure);
      setErrors(fields);
      if (!Object.keys(fields).length) setError(failureMessage(failure));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const title = `Extend ${PERIOD_LABELS[target.period]}`;
  return (
    <ModalDialog open title={title} busy={busy} onClose={onClose}>
      <p className="mt-3 text-sm">Currently ends {formatCalendarDate(target.end)}.</p>
      <form noValidate onSubmit={(event) => void submit(event)} className="mt-4 space-y-4">
        <Field
          label="New end date"
          value={newEnd}
          disabled={busy}
          error={errors.newEnd}
          onChange={(v) => {
            setNewEnd(v);
            setErrors((e) => ({ ...e, newEnd: "" }));
          }}
        />
        <div>
          <label htmlFor={`${ids}-reason`} className="block text-sm font-medium">
            Reason (required)
          </label>
          <textarea
            id={`${ids}-reason`}
            className={input + " mt-1 min-h-24"}
            value={reason}
            maxLength={500}
            required
            disabled={busy}
            aria-invalid={!!errors.reason}
            aria-describedby={errors.reason ? `${ids}-reason-error` : undefined}
            onChange={(event) => {
              setReason(event.target.value);
              setErrors((e) => ({ ...e, reason: "" }));
            }}
          />
          {errors.reason && (
            <p id={`${ids}-reason-error`} role="alert" className="mt-1 text-xs text-red-700">
              {`Error: ${errors.reason}`}
            </p>
          )}
        </div>
        {Object.entries(errors).some(
          ([name, message]) => message && name !== "newEnd" && name !== "reason",
        ) && (
          <p role="alert" className="text-brand-maroon text-sm">
            {Object.entries(errors)
              .filter(([name, message]) => message && name !== "newEnd" && name !== "reason")
              .map(([name, message]) => `${calendarFieldLabel(name)}: ${message}`)
              .join(" ")}
          </p>
        )}
        {error && (
          <p role="alert" className="text-brand-maroon text-sm">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={button} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={primary} disabled={busy}>
            {busy ? "Extending…" : title}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
