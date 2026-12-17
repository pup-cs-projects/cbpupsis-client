import type {
  EnrollmentExportFormat,
  EnrollmentGroupBy,
  EnrollmentReport,
  EnrollmentReportFilters,
} from "@cbpupsis/shared/reports";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState, type FormEvent } from "react";
import { reportKeys, scopeLabel } from "./access";
import { reportsDataSource, type ReportsDataSource, type TermOption } from "./dataSource";
import {
  button,
  card,
  ExportButtons,
  field,
  label,
  primary,
  ReportError,
  ScrollTable,
  TermField,
  type ReportTabProps,
} from "./reportUi";
import {
  count,
  isForbidden,
  pickedTerm,
  reportErrorMessage,
  saveBlob,
  termLabelOf,
} from "./reportUtils";

/** Term enrollment statuses the API stores (enrollment/constants.py). */
const STATUSES = [
  { value: "enrolled", label: "Enrolled" },
  { value: "ENROLLED_PENDING", label: "Enrolled, pending" },
  { value: "OFFICIALLY_ENROLLED", label: "Officially enrolled" },
] as const;

const GROUPS: { value: EnrollmentGroupBy; label: string; column: string }[] = [
  { value: "program", label: "By program", column: "Program" },
  { value: "status", label: "By enrollment status", column: "Enrollment status" },
  { value: "yearLevel", label: "By year level", column: "Year level" },
  { value: "sex", label: "By sex", column: "Sex" },
  { value: "section", label: "By section", column: "Section" },
];
const DRILL_GROUPS: EnrollmentGroupBy[] = ["yearLevel", "section"];

function groupInfo(value: EnrollmentGroupBy) {
  return GROUPS.find((group) => group.value === value) ?? GROUPS[0]!;
}

function groupName(groupBy: EnrollmentGroupBy, group: string): string {
  if (groupBy === "status") {
    return STATUSES.find((s) => s.value.toLowerCase() === group.toLowerCase())?.label ?? group;
  }
  if (groupBy === "yearLevel" && /^\d+$/.test(group)) return `Year ${group}`;
  return group || "Unspecified";
}

/** The Enrollment tab (US-RPT-001): counts by program, status, year level, sex, or section. */
export function EnrollmentReportsTab({
  dataSource = reportsDataSource,
  owner,
  position,
  onForbidden,
}: ReportTabProps & { dataSource?: ReportsDataSource }) {
  const ids = useId();
  const terms = useQuery({
    queryKey: reportKeys.terms(owner),
    queryFn: ({ signal }) => dataSource.terms(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const termOptions: TermOption[] = terms.data ?? [];
  const [termChoice, setTermChoice] = useState("");
  const [typedTerm, setTypedTerm] = useState("");
  const [program, setProgram] = useState("");
  const [status, setStatus] = useState("");
  const [termError, setTermError] = useState<string | null>(null);
  const [applied, setApplied] = useState<EnrollmentReportFilters | null>(null);
  const [appliedTermLabel, setAppliedTermLabel] = useState("");
  const [groupBy, setGroupBy] = useState<EnrollmentGroupBy>("program");
  const [drill, setDrill] = useState<string | null>(null);
  const [exporting, setExporting] = useState<EnrollmentExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const filters: EnrollmentReportFilters | null = applied && {
    ...applied,
    groupBy,
    ...(drill ? { programCode: drill } : {}),
  };
  const report = useQuery({
    queryKey: reportKeys.enrollment(owner, filters),
    queryFn: ({ signal }) => dataSource.enrollment(filters!, signal),
    enabled: filters !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const reportForbidden = isForbidden(report.error);
  useEffect(() => {
    if (reportForbidden) onForbidden();
  }, [reportForbidden, onForbidden]);

  function generate(event: FormEvent) {
    event.preventDefault();
    const picked = pickedTerm(termOptions, terms.isPending, termChoice, typedTerm);
    if ("error" in picked) {
      setTermError(picked.error);
      return;
    }
    const termId = picked.id;
    setTermError(null);
    setExportError(null);
    setDrill(null);
    setGroupBy("program");
    setAppliedTermLabel(termLabelOf(termOptions, termId));
    const next: EnrollmentReportFilters = {
      termId,
      groupBy: "program",
      ...(program.trim() ? { programCode: program.trim() } : {}),
      ...(status ? { status } : {}),
    };
    if (filters && JSON.stringify(next) === JSON.stringify(filters)) void report.refetch();
    setApplied(next);
  }

  async function download(format: EnrollmentExportFormat) {
    if (!filters || exporting) return;
    setExporting(format);
    setExportError(null);
    try {
      const blob = await dataSource.exportEnrollment(filters, format);
      saveBlob(blob, `enrollment-report.${format}`);
    } catch (error) {
      if (isForbidden(error)) onForbidden();
      else setExportError(reportErrorMessage(error));
    } finally {
      setExporting(null);
    }
  }

  const appliedProgram = drill ?? applied?.programCode;
  const appliedStatus = STATUSES.find((s) => s.value === applied?.status)?.label;
  const filterSummary = [
    `Term: ${appliedTermLabel}`,
    `Program: ${appliedProgram ?? "All programs"}`,
    `Status: ${appliedStatus ?? "All statuses"}`,
  ].join(", ");
  const groupChoices = drill ? GROUPS.filter((g) => DRILL_GROUPS.includes(g.value)) : GROUPS;

  return (
    <div className="mt-6 space-y-6">
      <section className={card} aria-labelledby={`${ids}-filters`}>
        <h2 id={`${ids}-filters`} className="text-brand-ink text-lg font-bold">
          Enrollment report
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          {scopeLabel(position)}. Fields marked * are required.
        </p>
        <form
          noValidate
          onSubmit={generate}
          className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <TermField
            id={`${ids}-term`}
            options={termOptions}
            pending={terms.isPending}
            choice={termChoice}
            typed={typedTerm}
            error={termError}
            onChoice={(value) => {
              setTermChoice(value);
              setTermError(null);
            }}
            onTyped={(value) => {
              setTypedTerm(value);
              setTermError(null);
            }}
          />
          <label className={label}>
            Program code
            <input
              className={field + " mt-2"}
              value={program}
              placeholder="All programs"
              autoComplete="off"
              onChange={(event) => setProgram(event.target.value)}
            />
          </label>
          <label className={label}>
            Enrollment status
            <select
              className={field + " mt-2"}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className={primary + " w-full"}
              disabled={terms.isPending || report.isFetching}
            >
              {report.isFetching ? "Generating…" : "Generate report"}
            </button>
          </div>
        </form>
      </section>

      {filters && (
        <ReportResults
          report={report.data}
          pending={report.isPending}
          error={report.error && !isForbidden(report.error) ? report.error : null}
          onRetry={() => void report.refetch()}
          groupBy={groupBy}
          groupChoices={groupChoices}
          onGroupBy={setGroupBy}
          drill={drill}
          onDrill={(program) => {
            setDrill(program);
            setGroupBy("yearLevel");
          }}
          onUndrill={() => {
            setDrill(null);
            setGroupBy("program");
          }}
          filterSummary={filterSummary}
          exporting={exporting}
          exportError={exportError}
          onExport={(format) => void download(format)}
        />
      )}
    </div>
  );
}

function ReportResults({
  report,
  pending,
  error,
  onRetry,
  groupBy,
  groupChoices,
  onGroupBy,
  drill,
  onDrill,
  onUndrill,
  filterSummary,
  exporting,
  exportError,
  onExport,
}: {
  report: EnrollmentReport | undefined;
  pending: boolean;
  error: Error | null;
  onRetry: () => void;
  groupBy: EnrollmentGroupBy;
  groupChoices: typeof GROUPS;
  onGroupBy: (value: EnrollmentGroupBy) => void;
  drill: string | null;
  onDrill: (program: string) => void;
  onUndrill: () => void;
  filterSummary: string;
  exporting: EnrollmentExportFormat | null;
  exportError: string | null;
  onExport: (format: EnrollmentExportFormat) => void;
}) {
  const ids = useId();
  const info = groupInfo(groupBy);
  const canDrill = groupBy === "program" && !drill;
  const hasRows = !!report && report.rows.length > 0;
  const max = report ? Math.max(1, ...report.rows.map((row) => row.count)) : 1;

  return (
    <section className={card + " space-y-5"} aria-labelledby={`${ids}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={`${ids}-title`} className="text-brand-ink text-lg font-bold">
            {drill ? `Program ${drill}` : "Enrollment counts"}
          </h2>
          <p className="text-brand-muted mt-1 text-sm break-words">{filterSummary}</p>
          {drill && (
            <button type="button" className={button + " mt-3"} onClick={onUndrill}>
              Back to all programs
            </button>
          )}
        </div>
        <ExportButtons disabled={!hasRows} exporting={exporting} onExport={onExport} />
      </div>
      {exportError && (
        <p role="alert" className="text-sm text-red-700">
          {exportError}
        </p>
      )}
      <label className={label + " max-w-xs"}>
        Group by
        <select
          className={field + " mt-2"}
          value={groupBy}
          onChange={(event) => onGroupBy(event.target.value as EnrollmentGroupBy)}
        >
          {groupChoices.map((group) => (
            <option key={group.value} value={group.value}>
              {group.label}
            </option>
          ))}
        </select>
      </label>

      {pending ? (
        <p role="status">Generating the enrollment report…</p>
      ) : error ? (
        <ReportError error={error} onRetry={onRetry} />
      ) : !hasRows ? (
        <p role="status" className="text-brand-muted py-6 text-sm">
          No enrolled students match these filters: {filterSummary}.
        </p>
      ) : (
        <>
          <div className="bg-brand-paper rounded-xl p-4">
            <p className="text-brand-muted text-xs font-semibold tracking-wide uppercase">
              Total enrolled
            </p>
            <p className="text-brand-maroon mt-1 text-3xl font-bold">
              {count.format(report.total)}
            </p>
          </div>
          <figure className="min-w-0">
            <figcaption className="text-brand-ink text-sm font-semibold">
              Enrollment {info.label.toLowerCase()}
              <span className="text-brand-muted block text-xs font-normal">
                The table below lists the same numbers.
              </span>
            </figcaption>
            {/* The table is the chart's text alternative, so the bars are hidden from readers. */}
            <div aria-hidden="true" className="mt-3 space-y-2" data-testid="enrollment-chart">
              {report.rows.map((row) => {
                const bar = (
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="w-20 shrink-0 truncate text-left text-xs sm:w-28">
                      {groupName(groupBy, row.group)}
                    </span>
                    <span className="bg-brand-paper h-6 min-w-0 flex-1 rounded">
                      <span
                        className="bg-brand-maroon block h-6 rounded"
                        style={{ width: `${Math.max(2, (row.count / max) * 100)}%` }}
                      />
                    </span>
                    <span className="w-12 shrink-0 text-right text-xs">
                      {count.format(row.count)}
                    </span>
                  </span>
                );
                return canDrill ? (
                  <button
                    key={row.group}
                    type="button"
                    tabIndex={-1}
                    className="block w-full cursor-pointer hover:opacity-80"
                    onClick={() => onDrill(row.group)}
                  >
                    {bar}
                  </button>
                ) : (
                  <div key={row.group}>{bar}</div>
                );
              })}
            </div>
          </figure>
          <ScrollTable label="Enrollment counts table">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Enrollment counts {info.label.toLowerCase()}. {filterSummary}
              </caption>
              <thead className="bg-brand-maroon text-white">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    {info.column}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Students
                  </th>
                  {canDrill && (
                    <th scope="col" className="px-4 py-3">
                      <span className="sr-only">Drill down</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr key={row.group} className="border-brand-border/25 border-b">
                    <th scope="row" className="px-4 py-3 font-medium">
                      {groupName(groupBy, row.group)}
                    </th>
                    <td className="px-4 py-3 text-right">{count.format(row.count)}</td>
                    {canDrill && (
                      <td className="px-4 py-2 text-right">
                        <button
                          type="button"
                          className={button}
                          aria-label={`Details for ${row.group}`}
                          onClick={() => onDrill(row.group)}
                        >
                          Details
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <th scope="row" className="px-4 py-3">
                    Total
                  </th>
                  <td className="px-4 py-3 text-right">{count.format(report.total)}</td>
                  {canDrill && <td />}
                </tr>
              </tfoot>
            </table>
          </ScrollTable>
        </>
      )}
    </section>
  );
}
