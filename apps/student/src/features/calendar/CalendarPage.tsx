import { errorMessage } from "@cbpupsis/shared/api";
import {
  formatCalendarDate,
  formatCalendarRange,
  PERIOD_LABELS,
  type TermCalendar,
} from "@cbpupsis/shared/calendar";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, CalendarDays } from "lucide-react";
import type { ReactNode } from "react";

import "@cbpupsis/account/styles.css";
import { calendarApi, session } from "../../lib/auth";
import { DashboardLayout } from "../dashboard/DashboardLayout";

const CARD = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold bg-brand-crimson hover:bg-brand-crimson-dark text-white";

const calendarDataSource = {
  current: (signal?: AbortSignal) =>
    session.authorized((token) => calendarApi.current(token, signal)),
};

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="border-brand-border/25 flex flex-col gap-1 border-b py-3 last:border-b-0 sm:flex-row sm:justify-between sm:gap-4">
      <span className="text-brand-muted text-sm">{label}</span>
      <span className="text-brand-ink text-sm font-medium sm:text-right">{children}</span>
    </li>
  );
}

function TermCard({ heading, term }: { heading: string; term: TermCalendar | null }) {
  return (
    <section className={CARD} aria-labelledby={`calendar-${heading}`}>
      <h2
        id={`calendar-${heading}`}
        className="text-brand-ink flex items-center gap-2 text-lg font-bold"
      >
        <CalendarDays aria-hidden="true" className="text-brand-crimson size-5 shrink-0" />
        {heading === "current" ? "Current term" : "Next term"}
        {term && `: ${term.academicYear} ${term.semester}`}
      </h2>
      {!term ? (
        <p className="text-brand-muted mt-3 text-sm">
          {heading === "current"
            ? "No current term has been set yet."
            : "The next term has not been set yet."}
        </p>
      ) : (
        <>
          <ul className="mt-3">
            <Item label="Term">{formatCalendarRange(term.termStart, term.termEnd)}</Item>
            {term.finalExamsStart && (
              <Item label="Final exams start">{formatCalendarDate(term.finalExamsStart)}</Item>
            )}
            {term.enrollmentPeriods.map((period) => (
              <Item key={period.type} label={PERIOD_LABELS[period.type]}>
                {formatCalendarRange(period.start, period.end)}
                {period.isOpen && (
                  <span className="text-brand-success ml-2 inline-flex items-center gap-1">
                    <CalendarCheck aria-hidden="true" className="size-4" />
                    Open now
                  </span>
                )}
              </Item>
            ))}
            {term.addDropDeadline && (
              <Item label="Add and drop deadline">{formatCalendarDate(term.addDropDeadline)}</Item>
            )}
            {term.gradeSubmissionDeadline && (
              <Item label="Grade submission deadline">
                {formatCalendarDate(term.gradeSubmissionDeadline)}
              </Item>
            )}
          </ul>
          <h3 className="mt-4 text-sm font-semibold">Holidays</h3>
          {term.holidays.length ? (
            <ul className="mt-1">
              {term.holidays.map((holiday) => (
                <Item key={`${holiday.name}-${holiday.start}`} label={holiday.name}>
                  {formatCalendarRange(holiday.start, holiday.end)}
                </Item>
              ))}
            </ul>
          ) : (
            <p className="text-brand-muted mt-1 text-sm">No holidays in this term.</p>
          )}
        </>
      )}
    </section>
  );
}

/** US-ACAD-003: the current and next term's dates, periods, and holidays, read only. */
export function CalendarPage() {
  const calendar = useQuery({
    queryKey: ["academic-calendar", "current"],
    queryFn: ({ signal }) => calendarDataSource.current(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
            <li>Academics</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-brand-ink font-semibold">
              Academic calendar
            </li>
          </ol>
        </nav>
        <div>
          <h1 className="text-brand-crimson text-3xl font-bold tracking-tight sm:text-4xl">
            Academic Calendar
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-neutral-600">
            Term dates, enrollment periods, and holidays. All dates are Philippine time.
          </p>
        </div>
        {calendar.isPending && <p role="status">Loading the academic calendar…</p>}
        {calendar.isError && (
          <div className={`${CARD} text-center`}>
            <p role="alert" className="text-brand-ink font-semibold">
              We couldn&apos;t load the academic calendar. {errorMessage(calendar.error)}
            </p>
            <button
              type="button"
              className={`${PRIMARY} mt-5`}
              onClick={() => void calendar.refetch()}
            >
              Retry
            </button>
          </div>
        )}
        {calendar.isSuccess &&
          (!calendar.data.current && !calendar.data.next ? (
            <p className={`${CARD} text-brand-muted text-sm`}>
              The academic calendar has not been published yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <TermCard heading="current" term={calendar.data.current} />
              <TermCard heading="next" term={calendar.data.next} />
            </div>
          ))}
      </div>
    </DashboardLayout>
  );
}
