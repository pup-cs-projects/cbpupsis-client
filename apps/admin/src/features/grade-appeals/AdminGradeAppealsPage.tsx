import { errorMessage } from "@cbpupsis/shared/api";
import { GradeAppealReviewList, type GradeAppealReviewSource } from "@cbpupsis/ui/grade-appeals";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { useMe } from "../sign-in/useAdminAuth";
import { canDecideGradeAppeals, canReadGradeAppeals, gradeAppealScopeLabel } from "./access";
import { adminGradeAppealSource } from "./dataSource";

const button =
  "focus-visible:outline-offset-0! inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-maroon bg-white px-4 py-2 text-sm font-semibold text-brand-maroon hover:bg-brand-paper";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-4 shadow-sm sm:p-6";

/**
 * US-FORM-002: escalated grade appeals, one page for Chair, Dean, and Registrar. The API decides
 * which appeals each role sees; only the Department Chair approves or rejects a Pending Chair one.
 */
export function AdminGradeAppealsPage({
  dataSource = adminGradeAppealSource,
}: {
  dataSource?: GradeAppealReviewSource;
}) {
  const me = useMe();
  const position = me.data?.position;
  const allowed = me.isSuccess && canReadGradeAppeals(position);
  const chair = canDecideGradeAppeals(position);
  const [forbidden, setForbidden] = useState(false);
  const denied = forbidden || (me.isSuccess && !allowed);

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
              <li aria-current="page">Grade appeals</li>
            </ol>
          </nav>
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Grade appeals</h1>
          {allowed && !denied && (
            <p className="text-brand-muted mt-2 max-w-2xl text-sm leading-relaxed">
              {gradeAppealScopeLabel(position)}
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
          <GradeAppealReviewList
            key={me.data.id}
            source={dataSource}
            decider={chair}
            canDecide={(appeal) => chair && appeal.status === "PENDING_CHAIR"}
            label="Escalated grade appeals in your scope"
            emptyText="No escalated grade appeals to show."
            onForbidden={() => setForbidden(true)}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
