import { termLabel } from "@cbpupsis/shared/fees";
import type {
  CollectionFigures,
  CollectionsReportFilters,
  FinancialExportFormat,
  RevenueReportFilters,
} from "@cbpupsis/shared/reports";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { reportKeys } from "./access";
import type { TermOption } from "./dataSource";
import { financialReportsSource, type FinancialReportsSource } from "./financialDataSource";
import {
  card,
  ExportButtons,
  primary,
  ReportError,
  ScrollTable,
  TermField,
  type ReportTabProps,
} from "./reportUi";
import { isForbidden, pickedTerm, reportErrorMessage, saveBlob, termLabelOf } from "./reportUtils";

const REPORTS = [
  { id: "collections", label: "Collections" },
  { id: "revenue", label: "Revenue" },
] as const;
type FinancialReportId = (typeof REPORTS)[number]["id"];

const FEE_NAMES: Record<string, string> = {
  TUITION: "Tuition",
  REGISTRATION: "Registration",
  LAB: "Laboratory",
  MISC: "Miscellaneous",
  LATE_PENALTY: "Late penalty",
  OTHER: "Other",
};

const NOT_FOUND =
  "We could not find that term. Choose another term, then generate the report again.";

/**
 * A peso amount exactly as the API sends it (a two-place decimal string), with the peso sign and
 * thousands separators added. The digits are never turned into a float, so nothing is rounded.
 */
function peso(amount: string): string {
  const negative = amount.startsWith("-");
  const [whole = "0", cents = "00"] = amount.replace(/^-/, "").split(".");
  return `${negative ? "-" : ""}₱${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
}

interface FinancialTabProps extends ReportTabProps {
  dataSource: FinancialReportsSource;
}

/** The Financial tab (US-RPT-003): collections by term and revenue over a term range. */
export function FinancialReportsTab({
  dataSource = financialReportsSource,
  ...props
}: ReportTabProps & { dataSource?: FinancialReportsSource }) {
  const id = useId();
  const [report, setReport] = useState<FinancialReportId>("collections");
  const shared = { ...props, dataSource };
  return (
    <div className="mt-6 space-y-6">
      <fieldset className={card}>
        <legend className="sr-only">Financial report</legend>
        <p className="text-brand-ink text-lg font-bold" aria-hidden="true">
          Financial report
        </p>
        <p className="text-brand-muted mt-1 text-sm">
          Totals for every program. Amounts are in Philippine pesos.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {REPORTS.map((item) => (
            <label
              key={item.id}
              className={
                "has-focus-visible:outline-brand-maroon inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold has-focus-visible:outline-2 " +
                (report === item.id
                  ? "border-brand-maroon bg-brand-paper text-brand-maroon"
                  : "border-brand-border/40 text-brand-ink")
              }
            >
              <input
                type="radio"
                name={`${id}-report`}
                value={item.id}
                checked={report === item.id}
                onChange={() => setReport(item.id)}
                className="accent-brand-maroon size-4"
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      {report === "collections" ? <Collections {...shared} /> : <Revenue {...shared} />}
    </div>
  );
}

/** One report's query and export, keyed by the filters last generated. */
function useFinancialReport<F, R>(
  props: FinancialTabProps,
  name: FinancialReportId,
  applied: F | null,
  load: (filters: F, signal?: AbortSignal) => Promise<R>,
  file: (filters: F, format: FinancialExportFormat) => Promise<Blob>,
  filename: string,
) {
  const { owner, onForbidden } = props;
  const query = useQuery({
    queryKey: reportKeys.financial(owner, name, applied),
    queryFn: ({ signal }) => load(applied!, signal),
    enabled: applied !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const forbidden = isForbidden(query.error);
  useEffect(() => {
    if (forbidden) onForbidden();
  }, [forbidden, onForbidden]);
  const [exporting, setExporting] = useState<FinancialExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  async function download(format: FinancialExportFormat) {
    if (!applied || exporting) return;
    setExporting(format);
    setExportError(null);
    try {
      saveBlob(await file(applied, format), `${filename}.${format}`);
    } catch (error) {
      if (isForbidden(error)) onForbidden();
      else setExportError(reportErrorMessage(error, NOT_FOUND));
    } finally {
      setExporting(null);
    }
  }

  return {
    query,
    error: query.error && !forbidden ? query.error : null,
    exporting,
    exportError,
    clearExportError: () => setExportError(null),
    download: (format: FinancialExportFormat) => void download(format),
  };
}

function useFinanceTerms(props: FinancialTabProps) {
  const terms = useQuery({
    queryKey: reportKeys.financeTerms(props.owner),
    queryFn: ({ signal }) => props.dataSource.terms(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  return { options: terms.data ?? ([] as TermOption[]), pending: terms.isPending };
}

/** One term picker's own state (a form can hold two, for a range). */
function useTermPick(options: TermOption[], pending: boolean) {
  const [choice, setChoice] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  return {
    pick: () => {
      const picked = pickedTerm(options, pending, choice, typed);
      setError("error" in picked ? picked.error : null);
      return "id" in picked ? picked.id : null;
    },
    field: (id: string, text: string) => (
      <TermField
        id={id}
        text={text}
        options={options}
        pending={pending}
        choice={choice}
        typed={typed}
        error={error}
        onChoice={(value) => {
          setChoice(value);
          setError(null);
        }}
        onTyped={(value) => {
          setTyped(value);
          setError(null);
        }}
      />
    ),
  };
}

/** Same filters again refetch; new filters start a new query. */
function apply<F>(next: F, current: F | null, set: (value: F) => void, refetch: () => unknown) {
  if (current && JSON.stringify(next) === JSON.stringify(current)) void refetch();
  set(next);
}

function ResultCard({
  title,
  summary,
  name,
  canExport,
  state,
  children,
}: {
  title: string;
  summary: string;
  name: string;
  canExport: boolean;
  state: ReturnType<typeof useFinancialReport>;
  children: ReactNode;
}) {
  const ids = useId();
  return (
    <section className={card + " space-y-5"} aria-labelledby={`${ids}-title`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={`${ids}-title`} className="text-brand-ink text-lg font-bold">
            {title}
          </h2>
          <p className="text-brand-muted mt-1 text-sm break-words">{summary}</p>
        </div>
        <ExportButtons
          disabled={!canExport}
          exporting={state.exporting}
          onExport={state.download}
          name={name}
        />
      </div>
      {state.exportError && (
        <p role="alert" className="text-sm text-red-700">
          {state.exportError}
        </p>
      )}
      {state.query.isPending ? (
        <p role="status">Generating the {name}…</p>
      ) : state.error ? (
        <ReportError
          error={state.error}
          onRetry={() => void state.query.refetch()}
          notFound={NOT_FOUND}
        />
      ) : (
        children
      )}
    </section>
  );
}

function GenerateButton({ busy, disabled }: { busy: boolean; disabled: boolean }) {
  return (
    <div className="flex items-end">
      <button type="submit" className={primary + " w-full"} disabled={disabled || busy}>
        {busy ? "Generating…" : "Generate report"}
      </button>
    </div>
  );
}

const cell = "px-3 py-3 text-right whitespace-nowrap";

function FigureCells({ row }: { row: CollectionFigures }) {
  return (
    <>
      <td className={cell}>{peso(row.assessed)}</td>
      <td className={cell}>{peso(row.fheCovered)}</td>
      <td className={cell}>{peso(row.collected)}</td>
      <td className={cell}>{peso(row.outstanding)}</td>
      <td className={cell}>
        {row.collectionRate === null ? "None owed" : `${row.collectionRate}%`}
      </td>
    </>
  );
}

// --------------------------------------------------------------------------------------------
// Collections (AC-RPT-003.1)
// --------------------------------------------------------------------------------------------

function Collections(props: FinancialTabProps) {
  const ids = useId();
  const terms = useFinanceTerms(props);
  const term = useTermPick(terms.options, terms.pending);
  const [applied, setApplied] = useState<CollectionsReportFilters | null>(null);
  const [termText, setTermText] = useState("");
  const state = useFinancialReport(
    props,
    "collections",
    applied,
    props.dataSource.collections,
    props.dataSource.exportCollections,
    "collections-report",
  );

  function generate(event: FormEvent) {
    event.preventDefault();
    const termId = term.pick();
    if (!termId) return;
    state.clearExportError();
    setTermText(termLabelOf(terms.options, termId));
    apply({ termId }, applied, setApplied, state.query.refetch);
  }

  const data = state.query.data;
  const summary = `Term: ${termText}`;

  return (
    <>
      <section className={card} aria-labelledby={`${ids}-filters`}>
        <h2 id={`${ids}-filters`} className="text-brand-ink text-lg font-bold">
          Collections
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          Assessed, FHE covered, collected, and outstanding per program for one term. Fields marked
          * are required.
        </p>
        <form noValidate onSubmit={generate} className="mt-4 grid gap-4 sm:grid-cols-3">
          {term.field(`${ids}-term`, "Term")}
          <GenerateButton busy={state.query.isFetching} disabled={terms.pending} />
        </form>
      </section>

      {applied && (
        <ResultCard
          title="Collections by program"
          summary={summary}
          name="collections report"
          canExport={!!data && data.programs.length > 0}
          state={state}
        >
          {!data || data.programs.length === 0 ? (
            <p role="status" className="text-brand-muted py-6 text-sm">
              No assessments match these filters: {summary}.
            </p>
          ) : (
            <ScrollTable label="Collections table">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Collections per program. {summary}</caption>
                <thead className="bg-brand-maroon text-white">
                  <tr>
                    <th scope="col" className="px-3 py-3">
                      Program
                    </th>
                    <th scope="col" className={cell}>
                      Assessed
                    </th>
                    <th scope="col" className={cell}>
                      FHE covered
                    </th>
                    <th scope="col" className={cell}>
                      Collected
                    </th>
                    <th scope="col" className={cell}>
                      Outstanding
                    </th>
                    <th scope="col" className={cell}>
                      Collection rate
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.programs.map((row) => (
                    <tr key={row.programId} className="border-brand-border/25 border-b">
                      <th scope="row" className="px-3 py-3 font-medium">
                        <abbr title={row.programName} className="no-underline">
                          {row.programCode}
                        </abbr>
                      </th>
                      <FigureCells row={row} />
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-bold">
                    <th scope="row" className="px-3 py-3">
                      All programs
                    </th>
                    <FigureCells row={data.overall} />
                  </tr>
                </tfoot>
              </table>
            </ScrollTable>
          )}
        </ResultCard>
      )}
    </>
  );
}

// --------------------------------------------------------------------------------------------
// Revenue (AC-RPT-003.2)
// --------------------------------------------------------------------------------------------

function Revenue(props: FinancialTabProps) {
  const ids = useId();
  const terms = useFinanceTerms(props);
  const from = useTermPick(terms.options, terms.pending);
  const to = useTermPick(terms.options, terms.pending);
  const [applied, setApplied] = useState<RevenueReportFilters | null>(null);
  const [rangeText, setRangeText] = useState("");
  const state = useFinancialReport(
    props,
    "revenue",
    applied,
    props.dataSource.revenue,
    props.dataSource.exportRevenue,
    "revenue-report",
  );

  function generate(event: FormEvent) {
    event.preventDefault();
    const fromTermId = from.pick();
    const toTermId = to.pick();
    if (!fromTermId || !toTermId) return;
    state.clearExportError();
    setRangeText(
      `From: ${termLabelOf(terms.options, fromTermId)}, To: ${termLabelOf(terms.options, toTermId)}`,
    );
    apply({ fromTermId, toTermId }, applied, setApplied, state.query.refetch);
  }

  const data = state.query.data;

  return (
    <>
      <section className={card} aria-labelledby={`${ids}-filters`}>
        <h2 id={`${ids}-filters`} className="text-brand-ink text-lg font-bold">
          Revenue
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          Collected amounts per term, program, and fee type over a range of terms. Fields marked *
          are required.
        </p>
        <form noValidate onSubmit={generate} className="mt-4 grid gap-4 sm:grid-cols-3">
          {from.field(`${ids}-from`, "From term")}
          {to.field(`${ids}-to`, "To term")}
          <GenerateButton busy={state.query.isFetching} disabled={terms.pending} />
        </form>
      </section>

      {applied && (
        <ResultCard
          title="Revenue by term, program, and fee type"
          summary={rangeText}
          name="revenue report"
          canExport={!!data && data.rows.length > 0}
          state={state}
        >
          {!data || data.rows.length === 0 ? (
            <p role="status" className="text-brand-muted py-6 text-sm">
              No collections match these filters: {rangeText}.
            </p>
          ) : (
            <ScrollTable label="Revenue table">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Revenue collected. {rangeText}</caption>
                <thead className="bg-brand-maroon text-white">
                  <tr>
                    <th scope="col" className="px-3 py-3">
                      Term
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Program
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Fee type
                    </th>
                    <th scope="col" className={cell}>
                      Collected
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr
                      key={`${row.termId}-${row.programId}-${row.feeType}`}
                      className="border-brand-border/25 border-b"
                    >
                      <td className="px-3 py-3 whitespace-nowrap">{termLabel(row)}</td>
                      <td className="px-3 py-3">
                        <abbr title={row.programName} className="no-underline">
                          {row.programCode}
                        </abbr>
                      </td>
                      <td className="px-3 py-3">{FEE_NAMES[row.feeType] ?? row.feeType}</td>
                      <td className={cell}>{peso(row.collected)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-bold">
                    <th scope="row" colSpan={3} className="px-3 py-3">
                      Total collected
                    </th>
                    <td className={cell}>{peso(data.collected)}</td>
                  </tr>
                </tfoot>
              </table>
            </ScrollTable>
          )}
        </ResultCard>
      )}
    </>
  );
}
