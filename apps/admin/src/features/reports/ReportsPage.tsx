import { errorMessage } from "@cbpupsis/shared/api";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import { AcademicReportsTab } from "./AcademicReportsTab";
import type { AcademicReportsSource } from "./academicDataSource";
import { FinancialReportsTab } from "./FinancialReportsTab";
import type { FinancialReportsSource } from "./financialDataSource";
import { reportTabNamed, reportTabsFor, type ReportTabId } from "./access";
import { reportsDataSource, type ReportsDataSource } from "./dataSource";
import { EnrollmentReportsTab } from "./EnrollmentReportsTab";
import { button, card, NOT_AVAILABLE } from "./reportUi";

/**
 * The shared admin reports page. Each tab shows only to the positions that hold its permission
 * (access.ts), `?tab=` picks one, and a tab the API refuses with 403 is hidden. The API scopes
 * every number, so the page never filters by role itself.
 */
export function ReportsPage({
  dataSource = reportsDataSource,
  academicSource,
  financialSource,
}: {
  dataSource?: ReportsDataSource;
  academicSource?: AcademicReportsSource;
  financialSource?: FinancialReportsSource;
}) {
  const me = useMe();
  const position = me.data?.position;
  const allowed = me.isSuccess ? reportTabsFor(position) : [];
  const [forbidden, setForbidden] = useState<ReportTabId[]>([]);
  const tabs = allowed.filter((tab) => !forbidden.includes(tab.id));
  const search: { tab?: unknown } = useSearch({ strict: false });
  const requested = reportTabNamed(search.tab);
  // A direct visit to a tab this role lacks, or a tab the API refused, shows NOT_AVAILABLE.
  const activeId = requested?.id ?? allowed[0]?.id;
  const active = tabs.find((tab) => tab.id === activeId);
  const navigate = useNavigate();
  const tabRefs = useRef<Partial<Record<ReportTabId, HTMLButtonElement | null>>>({});

  const forbid = useCallback(
    (id: ReportTabId) => setForbidden((ids) => (ids.includes(id) ? ids : [...ids, id])),
    [],
  );

  function select(id: ReportTabId) {
    void navigate({ to: "/reports", search: { tab: id }, replace: true });
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.findIndex((tab) => tab.id === active?.id);
    const next =
      event.key === "ArrowRight"
        ? tabs[(index + 1) % tabs.length]
        : event.key === "ArrowLeft"
          ? tabs[(index - 1 + tabs.length) % tabs.length]
          : event.key === "Home"
            ? tabs[0]
            : event.key === "End"
              ? tabs[tabs.length - 1]
              : undefined;
    if (!next) return;
    event.preventDefault();
    select(next.id);
    tabRefs.current[next.id]?.focus();
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 px-4 py-8 sm:px-8">
        <header>
          <nav aria-label="Breadcrumb">
            <ol className="text-brand-muted flex flex-wrap gap-1 text-sm">
              <li>
                <Link to="/dashboard" className="hover:underline">
                  Dashboard
                </Link>
                <span aria-hidden="true"> / </span>
              </li>
              <li aria-current="page">Reports</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Reports</h1>
          <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
            Totals for your scope only. Reports never show names or student numbers.
          </p>
        </header>
        {me.isPending ? (
          <p role="status">Checking access…</p>
        ) : me.isError ? (
          <div role="alert" className={card}>
            <p>{errorMessage(me.error)}</p>
            <button className={button + " mt-4"} onClick={() => void me.refetch()}>
              Retry
            </button>
          </div>
        ) : (
          <div key={`${me.data.id}:${me.data.position}`}>
            {tabs.length > 0 && (
              <div
                role="tablist"
                aria-label="Report type"
                className="border-brand-border/40 flex gap-2 overflow-x-auto border-b"
              >
                {tabs.map((tab, index) => {
                  const selected = tab.id === active?.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(node) => {
                        tabRefs.current[tab.id] = node;
                      }}
                      type="button"
                      role="tab"
                      id={`report-tab-${tab.id}`}
                      aria-selected={selected}
                      aria-controls={selected ? `report-panel-${tab.id}` : undefined}
                      tabIndex={selected || (!active && index === 0) ? 0 : -1}
                      onClick={() => select(tab.id)}
                      onKeyDown={onTabKey}
                      className={
                        "min-h-11 shrink-0 cursor-pointer border-b-2 px-4 py-2 text-sm font-bold tracking-wide uppercase focus-visible:outline-offset-0! " +
                        (selected
                          ? "text-brand-maroon border-brand-maroon"
                          : "text-brand-muted hover:text-brand-ink border-transparent")
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
            {!active ? (
              <section className={card + (tabs.length > 0 ? " mt-6" : "")}>
                <p role="alert">{NOT_AVAILABLE}</p>
                <Link to="/dashboard" className={button + " mt-4"}>
                  Back to dashboard
                </Link>
              </section>
            ) : (
              <div
                role="tabpanel"
                id={`report-panel-${active.id}`}
                aria-labelledby={`report-tab-${active.id}`}
              >
                {active.id === "enrollment" && (
                  <EnrollmentReportsTab
                    dataSource={dataSource}
                    owner={me.data.id}
                    position={position}
                    onForbidden={() => forbid("enrollment")}
                  />
                )}
                {active.id === "academic" && (
                  <AcademicReportsTab
                    dataSource={academicSource}
                    owner={me.data.id}
                    position={position}
                    onForbidden={() => forbid("academic")}
                  />
                )}
                {active.id === "financial" && (
                  <FinancialReportsTab
                    dataSource={financialSource}
                    owner={me.data.id}
                    position={position}
                    onForbidden={() => forbid("financial")}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
