import { AlertTriangle } from "lucide-react";

/**
 * One part of the dashboard the API could not read: its message and a Retry, in place of the
 * part itself. The rest of the page stays usable.
 */
export function PanelError({
  label,
  message,
  retrying,
  onRetry,
}: {
  /** What failed, such as "Announcements". */
  label: string;
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="status"
      className="border-brand-border/60 text-brand-ink flex min-w-0 flex-wrap items-center gap-3 rounded-xl border bg-white px-4 py-3"
    >
      <AlertTriangle aria-hidden="true" className="text-brand-maroon size-5 shrink-0" />
      <p className="min-w-0 flex-1 basis-40 text-sm break-words">
        <span className="font-bold">{label}:</span> {message}
      </p>
      <button
        type="button"
        aria-label={retrying ? `Retrying ${label}` : `Retry ${label}`}
        aria-disabled={retrying || undefined}
        onClick={() => !retrying && onRetry()}
        className="border-brand-maroon text-brand-maroon hover:bg-brand-cream min-h-11 rounded-lg border px-4 text-sm font-semibold aria-disabled:cursor-default aria-disabled:opacity-70"
      >
        {retrying ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
