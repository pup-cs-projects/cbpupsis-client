import { ApiError } from "@cbpupsis/shared/api";
import { isTyping, OTHER_TERM, reportErrorMessage, type TermOptionLike } from "./reportUtils";
import type { ReactNode } from "react";

/** Styles, helpers, and small widgets every reports tab shares. */

export const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
export const primary =
  button + " bg-brand-maroon! text-white! hover:bg-brand-maroon-dark! border-brand-maroon";
export const card =
  "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";
export const field =
  "border-brand-input-border focus-visible:outline-offset-0! min-h-11 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";
export const label = "block min-w-0 text-sm font-medium text-brand-ink";

/** What a role without a report sees, on a direct visit or after a 403. */
export const NOT_AVAILABLE = "This page is not available to your role.";

export type ExportFormat = "csv" | "pdf";

/** The props every report tab receives from the reports page. */
export interface ReportTabProps {
  owner: string;
  position: string | undefined;
  onForbidden: () => void;
}

/** Export CSV and Export PDF, disabled until there is something to export. */
export function ExportButtons({
  disabled,
  exporting,
  onExport,
  name,
}: {
  disabled: boolean;
  exporting: ExportFormat | null;
  onExport: (format: ExportFormat) => void;
  /** Names the report when a tab shows more than one, such as "standing report". */
  name?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {(["csv", "pdf"] as const).map((format) => {
        const text = format.toUpperCase();
        const visible = exporting === format ? `Exporting ${text}…` : `Export ${text}`;
        return (
          <button
            key={format}
            type="button"
            className={button}
            disabled={disabled || !!exporting}
            aria-label={name ? `${visible}, ${name}` : undefined}
            onClick={() => onExport(format)}
          >
            {visible}
          </button>
        );
      })}
    </div>
  );
}

/** A failed report: the message, the request id for bug reports, and a retry button. */
export function ReportError({
  error,
  onRetry,
  retryLabel = "Retry report",
  notFound,
}: {
  error: Error;
  onRetry: () => void;
  retryLabel?: string;
  notFound?: string;
}) {
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div role="alert" className="text-sm">
      <p>{reportErrorMessage(error, notFound)}</p>
      {requestId && <p className="text-brand-muted mt-1 text-xs">Request ID: {requestId}</p>}
      <button type="button" className={button + " mt-3"} onClick={onRetry}>
        {retryLabel}
      </button>
    </div>
  );
}

/** A table that scrolls sideways at 320px and can be reached by keyboard to do so. */
export function ScrollTable({ label: name, children }: { label: string; children: ReactNode }) {
  return (
    <div
      className="focus-visible:outline-brand-maroon overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
      role="region"
      aria-label={name}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
      tabIndex={0}
    >
      {children}
    </div>
  );
}

/**
 * A term picker that falls back to typing the term's id when the list is empty or the term is
 * missing from it. `choice` holds the picked id (or OTHER_TERM), `typed` the typed id.
 */
export function TermField({
  id,
  text = "Term",
  options,
  pending,
  choice,
  typed,
  error,
  onChoice,
  onTyped,
}: {
  id: string;
  text?: string;
  options: TermOptionLike[];
  pending: boolean;
  choice: string;
  typed: string;
  error: string | null;
  onChoice: (value: string) => void;
  onTyped: (value: string) => void;
}) {
  const typing = isTyping(options, pending, choice);
  return (
    <div className="min-w-0">
      {pending ? (
        <p role="status" className="text-sm">
          Loading terms…
        </p>
      ) : (
        <>
          {options.length > 0 && (
            <label className={label}>
              {text} *
              <select
                className={field + " mt-2"}
                value={choice}
                required
                aria-invalid={!!error && !typing}
                aria-describedby={`${id}-error`}
                onChange={(event) => onChoice(event.target.value)}
              >
                <option value="">Choose a term</option>
                {options.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.label}
                  </option>
                ))}
                <option value={OTHER_TERM}>Another term (enter its ID)</option>
              </select>
            </label>
          )}
          {typing && (
            <label className={label + (options.length > 0 ? " mt-3" : "")}>
              {text} ID *
              <input
                className={field + " mt-2"}
                value={typed}
                required
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!error}
                aria-describedby={`${id}-help ${id}-error`}
                onChange={(event) => onTyped(event.target.value)}
              />
            </label>
          )}
          {typing && (
            <p id={`${id}-help`} className="text-brand-muted mt-1 text-xs">
              The academic term&apos;s 36-character ID, such as
              30000000-0000-4000-8000-000000000001.
            </p>
          )}
        </>
      )}
      <p
        id={`${id}-error`}
        role={error ? "alert" : undefined}
        className="mt-1 text-xs text-red-700"
      >
        {error}
      </p>
    </div>
  );
}
