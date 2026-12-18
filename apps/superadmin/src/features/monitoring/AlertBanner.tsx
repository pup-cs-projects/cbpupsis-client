import { Link } from "@tanstack/react-router";

import { monitoringDataSource, type MonitoringDataSource } from "./dataSource";
import { formatInstant } from "./format";
import { useAlerts } from "./queries";

/**
 * AC-ADM-003.4: while any alarm fires, a banner at the top of every superadmin page names it and
 * when it started. It goes away once the alarm clears. A failed read shows nothing here; the
 * monitoring page says why.
 */
export function AlertBanner({
  dataSource = monitoringDataSource,
}: {
  dataSource?: MonitoringDataSource;
}) {
  const alerts = useAlerts(dataSource);
  const active = alerts.data?.active ?? [];
  if (active.length === 0) return null;

  return (
    <div
      role="alert"
      className="border-brand-maroon bg-brand-maroon/10 text-brand-ink mx-4 mt-4 rounded-xl border-2 p-4 text-sm sm:mx-6"
    >
      <p className="flex items-center gap-2 font-bold">
        <svg
          aria-hidden
          focusable={false}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-brand-maroon size-5 shrink-0"
        >
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </svg>
        {active.length === 1 ? "An alert is active" : `${active.length} alerts are active`}
      </p>
      <ul className="mt-2 space-y-1">
        {active.map((alert) => (
          <li key={`${alert.name}-${alert.startedAt}`} className="break-words">
            <strong>{alert.name}</strong>, firing since{" "}
            <time dateTime={alert.startedAt}>{formatInstant(alert.startedAt)}</time>
          </li>
        ))}
      </ul>
      <Link
        to="/monitoring"
        className="text-brand-maroon mt-2 inline-flex min-h-11 items-center font-semibold underline"
      >
        Open monitoring
      </Link>
    </div>
  );
}
