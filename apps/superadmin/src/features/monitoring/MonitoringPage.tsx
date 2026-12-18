import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  invalidFilter,
  isMonitoringUnavailable,
  type ErrorFilters,
  type HealthSummary,
} from "@cbpupsis/shared/monitoring";
import { useId, useState, type FormEvent } from "react";

import { SuperadminShell } from "../../app/SuperadminShell";
import { formatInstant } from "./format";
import { monitoringDataSource, type MonitoringDataSource } from "./dataSource";
import { ERROR_PAGE_SIZE, useAlerts, useErrorLog, useHealthSummary } from "./queries";

const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-border/40 bg-white px-4 py-2 text-sm font-semibold hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " border-brand-maroon! bg-brand-maroon! text-white hover:bg-brand-maroon-dark!";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const alertText = "text-brand-maroon text-sm font-semibold";
const field =
  "border-brand-input-border min-h-11 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";
const labelText = "block min-w-0 text-sm font-medium text-brand-ink";

/** The 503 message. Shown in place of numbers, never as zeros. */
export const UNAVAILABLE = "Monitoring data is unavailable right now";

const percent = (ratio: number) =>
  `${new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 }).format(ratio * 100)}%`;
const ms = (value: number | null) =>
  value === null
    ? "No traffic yet"
    : `${new Intl.NumberFormat("en-PH").format(Math.round(value))} ms`;

function retryHint(error: unknown) {
  if (!(error instanceof ApiError) || error.retryAt === undefined) return "";
  const seconds = Math.max(0, Math.ceil((error.retryAt - Date.now()) / 1000));
  return ` Try again in about ${seconds} seconds.`;
}

/** The failure box for one panel: its own words for a 503, the API's for anything else. */
function LoadError({
  what,
  error,
  onRetry,
  retryLabel,
}: {
  what: string;
  error: unknown;
  onRetry: () => void;
  retryLabel: string;
}) {
  const refused = error instanceof ApiError && error.status === 403;
  return (
    <div role="alert" className="space-y-2">
      <p className={alertText}>
        {refused
          ? "Only superadministrators can see system health."
          : isMonitoringUnavailable(error)
            ? `${UNAVAILABLE}.${retryHint(error)}`
            : `We could not load ${what}.`}
      </p>
      {!refused && !isMonitoringUnavailable(error) && (
        <p className="text-sm">{errorMessage(error)}</p>
      )}
      {!refused && (
        <button type="button" className={button} aria-label={retryLabel} onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-brand-border/25 min-w-0 rounded-xl border p-4">
      <dt className="text-brand-muted text-xs font-semibold">{label}</dt>
      <dd className="mt-1 text-xl font-bold break-words">{value}</dd>
      {note && <dd className="text-brand-muted mt-1 text-xs">{note}</dd>}
    </div>
  );
}

function SummaryTiles({ summary }: { summary: HealthSummary }) {
  return (
    <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
      <Tile label="Uptime, last 24 hours" value={percent(summary.uptime24h)} />
      <Tile label="Uptime, last 30 days" value={percent(summary.uptime30d)} />
      <Tile label="p90 response time" value={ms(summary.p90Ms)} note="Last 24 hours" />
      <Tile label="p95 response time" value={ms(summary.p95Ms)} note="Last 24 hours" />
      <Tile
        label="5xx error rate"
        value={percent(summary.errorRate5xx)}
        note={`Of ${new Intl.NumberFormat("en-PH").format(summary.requestCount24h)} requests in the last 24 hours`}
      />
      <Tile
        label="Last health check"
        value={
          summary.lastHealthCheckAt ? formatInstant(summary.lastHealthCheckAt) : "No check yet"
        }
      />
    </dl>
  );
}

/** A `datetime-local` value (Manila time, as typed) as the ISO instant the API reads. */
function toInstant(local: string): string | undefined {
  if (!local) return undefined;
  const date = new Date(`${local}:00+08:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

type FilterForm = { from: string; to: string; code: string; status: string };
const EMPTY_FORM: FilterForm = { from: "", to: "", code: "", status: "" };

/** Superadmin: platform health, the error log with filters, and recent alerts (US-ADM-003). */
export function MonitoringPage({
  dataSource = monitoringDataSource,
}: {
  dataSource?: MonitoringDataSource;
}) {
  const ids = useId();
  const summary = useHealthSummary(dataSource);
  const alerts = useAlerts(dataSource);
  const [form, setForm] = useState<FilterForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<Partial<Record<keyof FilterForm, string>>>({});
  const [filters, setFilters] = useState<ErrorFilters>({});
  const [offset, setOffset] = useState(0);
  const errors = useErrorLog(dataSource, filters, offset);

  const rejected = invalidFilter(errors.error);
  const rejectedField: keyof FilterForm | null =
    rejected === "from" || rejected === "to" || rejected === "code" || rejected === "status"
      ? rejected
      : null;
  const fieldError = (name: keyof FilterForm) =>
    formError[name] ??
    (rejectedField === name && errors.error instanceof ApiError
      ? (errors.error.detail ?? "Check this filter.")
      : undefined);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<keyof FilterForm, string>> = {};
    const status = form.status.trim();
    if (status && !/^[45]\d\d$/.test(status))
      found.status = "Enter an error status from 400 to 599.";
    const code = form.code.trim();
    if (code && !/^[A-Za-z0-9_]{1,64}$/.test(code))
      found.code = "Use letters, digits, and underscores, such as INTERNAL_ERROR.";
    const from = toInstant(form.from);
    const to = toInstant(form.to);
    if (from && to && from > to) found.from = "The start must be before the end.";
    setFormError(found);
    if (Object.keys(found).length > 0) return;
    setFilters({
      from,
      to,
      code: code || undefined,
      status: status ? Number(status) : undefined,
    });
    setOffset(0);
  };

  const filterInput = (name: keyof FilterForm, label: string, type: string, hint?: string) => {
    const error = fieldError(name);
    return (
      <div className="min-w-0">
        <label htmlFor={`${ids}-${name}`} className={labelText}>
          {label}
        </label>
        <input
          id={`${ids}-${name}`}
          type={type}
          inputMode={name === "status" ? "numeric" : undefined}
          className={field + " mt-2"}
          value={form[name]}
          placeholder={hint}
          onChange={(event) => {
            setForm({ ...form, [name]: event.target.value });
            setFormError({ ...formError, [name]: undefined });
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={`${ids}-${name}-error`}
        />
        <p id={`${ids}-${name}-error`} className={alertText + " mt-1 min-h-5"}>
          {error}
        </p>
      </div>
    );
  };

  const total = errors.data?.total ?? 0;

  return (
    <SuperadminShell>
      <div className="mx-auto max-w-[1200px] space-y-6">
        <header>
          <h1>Monitoring</h1>
          <p className="text-brand-muted max-w-2xl text-sm leading-relaxed">
            Platform health, refreshed every minute, with the error log and recent alerts.
          </p>
        </header>

        <section aria-labelledby={`${ids}-health`} className={card}>
          <h2 id={`${ids}-health`} className="text-base! font-bold">
            Platform health
          </h2>
          <div className="mt-4">
            {summary.isPending && <p role="status">Loading platform health…</p>}
            {summary.isError && (
              <LoadError
                what="platform health"
                error={summary.error}
                retryLabel="Retry loading platform health"
                onRetry={() => void summary.refetch()}
              />
            )}
            {summary.isSuccess && <SummaryTiles summary={summary.data} />}
          </div>
        </section>

        <section aria-labelledby={`${ids}-errors`} className={card}>
          <h2 id={`${ids}-errors`} className="text-base! font-bold">
            Error log
          </h2>
          <form
            noValidate
            onSubmit={apply}
            aria-label="Error log filters"
            className="mt-4 grid gap-x-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {filterInput("from", "From (Manila time)", "datetime-local")}
            {filterInput("to", "To (Manila time)", "datetime-local")}
            {filterInput("code", "Error code", "text", "INTERNAL_ERROR")}
            {filterInput("status", "Status", "text", "500")}
            <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-4">
              <button type="submit" className={primary}>
                Apply filters
              </button>
              <button
                type="button"
                className={button}
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setFormError({});
                  setFilters({});
                  setOffset(0);
                }}
              >
                Clear filters
              </button>
            </div>
          </form>

          <div className="mt-4">
            {errors.isPending && <p role="status">Loading the error log…</p>}
            {errors.isError && rejectedField === null && (
              <LoadError
                what="the error log"
                error={errors.error}
                retryLabel="Retry loading the error log"
                onRetry={() => void errors.refetch()}
              />
            )}
            {errors.isSuccess && errors.data.items.length === 0 && (
              <p>No errors were logged for these filters.</p>
            )}
            {errors.isSuccess && errors.data.items.length > 0 && (
              <>
                <div
                  className="focus-visible:outline-brand-maroon overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
                  role="region"
                  aria-label="Error log table"
                  // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
                  tabIndex={0}
                >
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Logged error responses, newest first</caption>
                    <thead className="bg-brand-maroon text-white">
                      <tr>
                        {["Time", "Endpoint", "Status", "Code", "Request ID"].map((text) => (
                          <th scope="col" className="px-4 py-3 whitespace-nowrap" key={text}>
                            {text}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {errors.data.items.map((entry, index) => (
                        <tr
                          key={`${entry.time}-${entry.requestId ?? index}`}
                          className="border-brand-border/25 border-b"
                        >
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <time dateTime={entry.time}>{formatInstant(entry.time)}</time>
                          </td>
                          <td className="px-4 py-3 align-top font-mono text-xs break-all">
                            {entry.endpoint}
                          </td>
                          <td className="px-4 py-3 align-top">{entry.status}</td>
                          <td className="px-4 py-3 align-top">
                            {entry.code ?? <span className="text-brand-muted">None</span>}
                          </td>
                          <td className="px-4 py-3 align-top font-mono text-xs break-all">
                            {entry.requestId ?? <span className="text-brand-muted">None</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <nav
                  aria-label="Error log pages"
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <p>
                    Showing {offset + 1} to {Math.min(offset + ERROR_PAGE_SIZE, total)} of {total}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={button}
                      disabled={offset === 0 || errors.isFetching}
                      onClick={() => setOffset(Math.max(0, offset - ERROR_PAGE_SIZE))}
                    >
                      Previous page
                    </button>
                    <button
                      type="button"
                      className={button}
                      disabled={offset + ERROR_PAGE_SIZE >= total || errors.isFetching}
                      onClick={() => setOffset(offset + ERROR_PAGE_SIZE)}
                    >
                      Next page
                    </button>
                  </div>
                </nav>
              </>
            )}
          </div>
        </section>

        <section aria-labelledby={`${ids}-alerts`} className={card}>
          <h2 id={`${ids}-alerts`} className="text-base! font-bold">
            Recent alerts
          </h2>
          <div className="mt-4">
            {alerts.isPending && <p role="status">Loading alerts…</p>}
            {alerts.isError && (
              <LoadError
                what="the alerts"
                error={alerts.error}
                retryLabel="Retry loading the alerts"
                onRetry={() => void alerts.refetch()}
              />
            )}
            {alerts.isSuccess && alerts.data.recent.length === 0 && (
              <p>No alerts fired in the last 30 days.</p>
            )}
            {alerts.isSuccess && alerts.data.recent.length > 0 && (
              <ul aria-label="Recent alerts" className="space-y-3 text-sm">
                {alerts.data.recent.map((alert) => (
                  <li
                    key={`${alert.name}-${alert.startedAt}`}
                    className="border-brand-border/25 rounded-xl border p-4"
                  >
                    <p className="font-semibold break-words">{alert.name}</p>
                    <p className="mt-1">
                      Started{" "}
                      <time dateTime={alert.startedAt}>{formatInstant(alert.startedAt)}</time>
                      {", "}
                      {alert.endedAt ? (
                        <>
                          ended <time dateTime={alert.endedAt}>{formatInstant(alert.endedAt)}</time>
                        </>
                      ) : (
                        "still firing"
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </SuperadminShell>
  );
}
