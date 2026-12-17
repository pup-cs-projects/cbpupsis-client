import { termLabel } from "@cbpupsis/shared/fees";
import type {
  AcademicExportFormat,
  GradeDistributionFilters,
  RetentionReport,
  RetentionReportFilters,
  StandingReportFilters,
} from "@cbpupsis/shared/reports";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import {
  academicReportsSource,
  type AcademicReportsSource,
  type CourseOption,
} from "./academicDataSource";
import { reportKeys, scopeLabel } from "./access";
import {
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
  OTHER_TERM,
  pickedTerm,
  reportErrorMessage,
  saveBlob,
  termLabelOf,
  UUID,
} from "./reportUtils";

/** What a suppressed group (1 to 4 students) shows instead of numbers (AC-RPT-002.6). */
const SUPPRESSED = "Fewer than 5 students";

const REPORTS = [
  { id: "grades", label: "Grade distribution" },
  { id: "standing", label: "Standing" },
  { id: "retention", label: "Retention" },
] as const;
type AcademicReportId = (typeof REPORTS)[number]["id"];

const TIER_NAMES: Record<string, string> = {
  GOOD_STANDING: "Good standing",
  WARNING_L1: "Warning level 1",
  WARNING_L2: "Warning level 2",
  PROBATION: "Probation",
  COLLEGE_DROPPING: "College dropping",
  UNIVERSITY_DISMISSAL: "University dismissal",
};

const NOT_FOUND = "We could not find that term, course, or program. Check it, then try again.";

interface AcademicTabProps extends ReportTabProps {
  dataSource: AcademicReportsSource;
}

/** The Academic tab (US-RPT-002): grade distribution, standing, and retention. */
export function AcademicReportsTab({
  dataSource = academicReportsSource,
  ...props
}: ReportTabProps & { dataSource?: AcademicReportsSource }) {
  const id = useId();
  const [report, setReport] = useState<AcademicReportId>("grades");
  const shared = { ...props, dataSource };
  return (
    <div className="mt-6 space-y-6">
      <fieldset className={card}>
        <legend className="sr-only">Academic report</legend>
        <p className="text-brand-ink text-lg font-bold" aria-hidden="true">
          Academic report
        </p>
        <p className="text-brand-muted mt-1 text-sm">{scopeLabel(props.position)}.</p>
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
      {report === "grades" ? (
        <GradeDistribution {...shared} />
      ) : report === "standing" ? (
        <Standing {...shared} />
      ) : (
        <Retention {...shared} />
      )}
    </div>
  );
}

/** One report's query and export, keyed by the filters last generated. */
function useAcademicReport<F, R>(
  props: AcademicTabProps,
  name: AcademicReportId,
  applied: F | null,
  load: (filters: F, signal?: AbortSignal) => Promise<R>,
  file: (filters: F, format: AcademicExportFormat) => Promise<Blob>,
  filename: string,
) {
  const { owner, onForbidden } = props;
  const query = useQuery({
    queryKey: reportKeys.academic(owner, name, applied),
    queryFn: ({ signal }) => load(applied!, signal),
    enabled: applied !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const forbidden = isForbidden(query.error);
  useEffect(() => {
    if (forbidden) onForbidden();
  }, [forbidden, onForbidden]);
  const [exporting, setExporting] = useState<AcademicExportFormat | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  async function download(format: AcademicExportFormat) {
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
    download: (format: AcademicExportFormat) => void download(format),
  };
}

function useTerms(props: AcademicTabProps) {
  const terms = useQuery({
    queryKey: reportKeys.terms(props.owner),
    queryFn: ({ signal }) => props.dataSource.terms(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [choice, setChoice] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const options = terms.data ?? [];
  return {
    options,
    pending: terms.isPending,
    pick: () => {
      const picked = pickedTerm(options, terms.isPending, choice, typed);
      setError("error" in picked ? picked.error : null);
      return "id" in picked ? picked.id : null;
    },
    field: (id: string) => (
      <TermField
        id={id}
        options={options}
        pending={terms.isPending}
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
  state: ReturnType<typeof useAcademicReport>;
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

function Suppressed() {
  return (
    <span className="text-brand-muted inline-flex items-center gap-1 italic">
      <span aria-hidden="true">🔒</span>
      {SUPPRESSED}
    </span>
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

// --------------------------------------------------------------------------------------------
// Grade distribution (AC-RPT-002.1)
// --------------------------------------------------------------------------------------------

function GradeDistribution(props: AcademicTabProps) {
  const ids = useId();
  const { dataSource, owner } = props;
  const terms = useTerms(props);
  const courses = useQuery({
    queryKey: reportKeys.courses(owner),
    queryFn: ({ signal }) => dataSource.courses(signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const courseOptions: CourseOption[] = courses.data ?? [];
  const [courseChoice, setCourseChoice] = useState("");
  const [typedCourse, setTypedCourse] = useState("");
  const [courseError, setCourseError] = useState<string | null>(null);
  const [applied, setApplied] = useState<GradeDistributionFilters | null>(null);
  const [termText, setTermText] = useState("");
  const state = useAcademicReport(
    props,
    "grades",
    applied,
    dataSource.gradeDistribution,
    dataSource.exportGradeDistribution,
    "grade-distribution-report",
  );
  const typingCourse =
    !courses.isPending && (courseOptions.length === 0 || courseChoice === OTHER_TERM);

  function generate(event: FormEvent) {
    event.preventDefault();
    const termId = terms.pick();
    const courseId = (typingCourse ? typedCourse : courseChoice).trim();
    const badCourse = !courseId
      ? "Choose a course."
      : !UUID.test(courseId)
        ? "Enter the course ID exactly as the catalog shows it."
        : null;
    setCourseError(badCourse);
    if (!termId || badCourse) return;
    state.clearExportError();
    setTermText(termLabelOf(terms.options, termId));
    apply({ termId, courseId }, applied, setApplied, state.query.refetch);
  }

  const data = state.query.data;
  const shown = data?.sections.filter((section) => !section.suppressed) ?? [];
  const summary = data
    ? `Term: ${termText}, Course: ${data.courseCode} ${data.courseTitle}`
    : `Term: ${termText}`;

  return (
    <>
      <section className={card} aria-labelledby={`${ids}-filters`}>
        <h2 id={`${ids}-filters`} className="text-brand-ink text-lg font-bold">
          Grade distribution
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          Finalized marks per section of one course. Fields marked * are required.
        </p>
        <form noValidate onSubmit={generate} className="mt-4 grid gap-4 sm:grid-cols-3">
          {terms.field(`${ids}-term`)}
          <div className="min-w-0">
            {courses.isPending ? (
              <p role="status" className="text-sm">
                Loading courses…
              </p>
            ) : (
              <>
                {courseOptions.length > 0 && (
                  <label className={label}>
                    Course *
                    <select
                      className={field + " mt-2"}
                      value={courseChoice}
                      required
                      aria-invalid={!!courseError && !typingCourse}
                      aria-describedby={`${ids}-course-error`}
                      onChange={(event) => {
                        setCourseChoice(event.target.value);
                        setCourseError(null);
                      }}
                    >
                      <option value="">Choose a course</option>
                      {courseOptions.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.label}
                        </option>
                      ))}
                      <option value={OTHER_TERM}>Another course (enter its ID)</option>
                    </select>
                  </label>
                )}
                {typingCourse && (
                  <label className={label + (courseOptions.length > 0 ? " mt-3" : "")}>
                    Course ID *
                    <input
                      className={field + " mt-2"}
                      value={typedCourse}
                      required
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={!!courseError}
                      aria-describedby={`${ids}-course-error`}
                      onChange={(event) => {
                        setTypedCourse(event.target.value);
                        setCourseError(null);
                      }}
                    />
                  </label>
                )}
              </>
            )}
            <p
              id={`${ids}-course-error`}
              role={courseError ? "alert" : undefined}
              className="mt-1 text-xs text-red-700"
            >
              {courseError}
            </p>
          </div>
          <GenerateButton
            busy={state.query.isFetching}
            disabled={terms.pending || courses.isPending}
          />
        </form>
      </section>

      {applied && (
        <ResultCard
          title={data ? `${data.courseCode}: grade distribution` : "Grade distribution"}
          summary={summary}
          name="grade distribution report"
          canExport={!!data && data.sections.length > 0}
          state={state}
        >
          {!data || data.sections.length === 0 ? (
            <p role="status" className="text-brand-muted py-6 text-sm">
              No finalized grades match these filters: {summary}.
            </p>
          ) : (
            <>
              {shown.length > 0 && (
                <figure className="min-w-0">
                  <figcaption className="text-brand-ink text-sm font-semibold">
                    Students per mark, by section
                    <span className="text-brand-muted block text-xs font-normal">
                      The table below lists the same numbers.
                    </span>
                  </figcaption>
                  {/* The table is the chart's text alternative, so the bars are hidden. */}
                  <div
                    aria-hidden="true"
                    className="mt-3 grid gap-4 md:grid-cols-2"
                    data-testid="grade-chart"
                  >
                    {shown.map((section) => {
                      const max = Math.max(1, ...Object.values(section.counts ?? {}));
                      return (
                        <div key={section.sectionId} className="min-w-0">
                          <p className="text-xs font-semibold">{section.sectionName}</p>
                          <div className="mt-2 space-y-1">
                            {data.marks.map((mark) => {
                              const n = section.counts?.[mark] ?? 0;
                              return (
                                <div key={mark} className="flex min-w-0 items-center gap-2">
                                  <span className="w-10 shrink-0 text-xs">{mark}</span>
                                  <span className="bg-brand-paper h-4 min-w-0 flex-1 rounded">
                                    <span
                                      className="bg-brand-maroon block h-4 rounded"
                                      style={{
                                        width: `${n === 0 ? 0 : Math.max(2, (n / max) * 100)}%`,
                                      }}
                                    />
                                  </span>
                                  <span className="w-8 shrink-0 text-right text-xs">{n}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </figure>
              )}
              <ScrollTable label="Grade distribution table">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Grade distribution per section. {summary}</caption>
                  <thead className="bg-brand-maroon text-white">
                    <tr>
                      <th scope="col" className="px-3 py-3">
                        Section
                      </th>
                      <th scope="col" className="px-3 py-3 text-right">
                        Students
                      </th>
                      {data.marks.map((mark) => (
                        <th key={mark} scope="col" className="px-3 py-3 text-right">
                          {mark}
                        </th>
                      ))}
                      <th scope="col" className="px-3 py-3 text-right">
                        Mean
                      </th>
                      <th scope="col" className="px-3 py-3 text-right">
                        Pass rate
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sections.map((section) => (
                      <tr key={section.sectionId} className="border-brand-border/25 border-b">
                        <th scope="row" className="px-3 py-3 font-medium whitespace-nowrap">
                          {section.sectionName}
                        </th>
                        {section.suppressed ? (
                          <td colSpan={data.marks.length + 3} className="px-3 py-3">
                            <Suppressed />
                          </td>
                        ) : (
                          <>
                            <td className="px-3 py-3 text-right">
                              {count.format(section.count ?? 0)}
                            </td>
                            {data.marks.map((mark) => (
                              <td key={mark} className="px-3 py-3 text-right">
                                {count.format(section.counts?.[mark] ?? 0)}
                              </td>
                            ))}
                            <td className="px-3 py-3 text-right">{section.mean ?? "None"}</td>
                            <td className="px-3 py-3 text-right">
                              {section.passRate === null ? "None" : `${section.passRate}%`}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            </>
          )}
        </ResultCard>
      )}
    </>
  );
}

// --------------------------------------------------------------------------------------------
// Standing (AC-RPT-002.2)
// --------------------------------------------------------------------------------------------

function Standing(props: AcademicTabProps) {
  const ids = useId();
  const { dataSource } = props;
  const terms = useTerms(props);
  const [program, setProgram] = useState("");
  const [applied, setApplied] = useState<StandingReportFilters | null>(null);
  const [termText, setTermText] = useState("");
  const state = useAcademicReport(
    props,
    "standing",
    applied,
    dataSource.standing,
    dataSource.exportStanding,
    "academic-standing-report",
  );

  function generate(event: FormEvent) {
    event.preventDefault();
    const termId = terms.pick();
    if (!termId) return;
    state.clearExportError();
    setTermText(termLabelOf(terms.options, termId));
    const code = program.trim();
    apply(
      { termId, ...(code ? { programCode: code } : {}) },
      applied,
      setApplied,
      state.query.refetch,
    );
  }

  const data = state.query.data;
  const summary = `Term: ${termText}, Program: ${applied?.programCode ?? "All programs"}`;

  return (
    <>
      <section className={card} aria-labelledby={`${ids}-filters`}>
        <h2 id={`${ids}-filters`} className="text-brand-ink text-lg font-bold">
          Academic standing
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          Students per standing tier by program and year level. Fields marked * are required.
        </p>
        <form noValidate onSubmit={generate} className="mt-4 grid gap-4 sm:grid-cols-3">
          {terms.field(`${ids}-term`)}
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
          <GenerateButton busy={state.query.isFetching} disabled={terms.pending} />
        </form>
      </section>

      {applied && (
        <ResultCard
          title="Standing by year level"
          summary={summary}
          name="standing report"
          canExport={!!data && data.rows.length > 0}
          state={state}
        >
          {!data || data.rows.length === 0 ? (
            <p role="status" className="text-brand-muted py-6 text-sm">
              No standing records match these filters: {summary}.
            </p>
          ) : (
            <ScrollTable label="Standing table">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Students per standing tier. {summary}</caption>
                <thead className="bg-brand-maroon text-white">
                  <tr>
                    <th scope="col" className="px-3 py-3">
                      Program and year
                    </th>
                    <th scope="col" className="px-3 py-3 text-right">
                      Students
                    </th>
                    {data.tiers.map((tier) => (
                      <th key={tier} scope="col" className="px-3 py-3 text-right">
                        {TIER_NAMES[tier] ?? tier}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr
                      key={`${row.programCode}-${row.yearLevel}`}
                      className="border-brand-border/25 border-b"
                    >
                      <th scope="row" className="px-3 py-3 font-medium whitespace-nowrap">
                        {row.programCode} Year {row.yearLevel}
                      </th>
                      {row.suppressed ? (
                        <td colSpan={data.tiers.length + 1} className="px-3 py-3">
                          <Suppressed />
                        </td>
                      ) : (
                        <>
                          <td className="px-3 py-3 text-right">{count.format(row.count ?? 0)}</td>
                          {data.tiers.map((tier) => (
                            <td key={tier} className="px-3 py-3 text-right">
                              {count.format(row.tiers?.[tier] ?? 0)}
                            </td>
                          ))}
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          )}
        </ResultCard>
      )}
    </>
  );
}

// --------------------------------------------------------------------------------------------
// Retention (AC-RPT-002.3)
// --------------------------------------------------------------------------------------------

function Retention(props: AcademicTabProps) {
  const ids = useId();
  const { dataSource } = props;
  const [year, setYear] = useState("");
  const [yearError, setYearError] = useState<string | null>(null);
  const [applied, setApplied] = useState<RetentionReportFilters | null>(null);
  const state = useAcademicReport(
    props,
    "retention",
    applied,
    dataSource.retention,
    dataSource.exportRetention,
    "retention-report",
  );

  function generate(event: FormEvent) {
    event.preventDefault();
    const entryYear = year.trim();
    if (!/^\d{4}$/.test(entryYear)) {
      setYearError("Enter a four-digit entry year, such as 2023.");
      return;
    }
    setYearError(null);
    state.clearExportError();
    apply({ entryYear }, applied, setApplied, state.query.refetch);
  }

  const data: RetentionReport | undefined = state.query.data;
  const summary = `Entry year: ${applied?.entryYear ?? ""}`;
  const empty = !data || (!data.suppressed && (data.cohortSize ?? 0) === 0);
  const value = (n: number | null) => (data?.suppressed ? <Suppressed /> : count.format(n ?? 0));

  return (
    <>
      <section className={card} aria-labelledby={`${ids}-filters`}>
        <h2 id={`${ids}-filters`} className="text-brand-ink text-lg font-bold">
          Retention
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          How many students of one entry year are enrolled in each later term. Fields marked * are
          required.
        </p>
        <form noValidate onSubmit={generate} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="min-w-0">
            <label className={label}>
              Entry year *
              <input
                className={field + " mt-2"}
                value={year}
                inputMode="numeric"
                maxLength={4}
                required
                autoComplete="off"
                aria-invalid={!!yearError}
                aria-describedby={`${ids}-year-error`}
                onChange={(event) => {
                  setYear(event.target.value);
                  setYearError(null);
                }}
              />
            </label>
            <p
              id={`${ids}-year-error`}
              role={yearError ? "alert" : undefined}
              className="mt-1 text-xs text-red-700"
            >
              {yearError}
            </p>
          </div>
          <GenerateButton busy={state.query.isFetching} disabled={false} />
        </form>
      </section>

      {applied && (
        <ResultCard
          title={`Retention of the ${applied.entryYear} cohort`}
          summary={summary}
          name="retention report"
          canExport={!empty}
          state={state}
        >
          {empty ? (
            <p role="status" className="text-brand-muted py-6 text-sm">
              No students entered in {applied.entryYear} within your scope.
            </p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["Cohort size", data.cohortSize],
                    ["Shifted", data.shifted],
                    ["Dropped", data.dropped],
                    ["Graduated", data.graduated],
                  ] as const
                ).map(([name, n]) => (
                  <div key={name} className="bg-brand-paper min-w-0 rounded-xl p-3">
                    <dt className="text-brand-muted text-xs font-semibold tracking-wide uppercase">
                      {name}
                    </dt>
                    <dd className="text-brand-maroon mt-1 text-lg font-bold">{value(n)}</dd>
                  </div>
                ))}
              </dl>
              <ScrollTable label="Retention table">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Students enrolled per term. {summary}</caption>
                  <thead className="bg-brand-maroon text-white">
                    <tr>
                      <th scope="col" className="px-3 py-3">
                        Term
                      </th>
                      <th scope="col" className="px-3 py-3 text-right">
                        Enrolled
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.terms.map((term) => (
                      <tr key={term.termId} className="border-brand-border/25 border-b">
                        <th scope="row" className="px-3 py-3 font-medium">
                          {termLabel(term)}
                        </th>
                        <td className="px-3 py-3 text-right">{value(term.enrolled)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            </>
          )}
        </ResultCard>
      )}
    </>
  );
}
