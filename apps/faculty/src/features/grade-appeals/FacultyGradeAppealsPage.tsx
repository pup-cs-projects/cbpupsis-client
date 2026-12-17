import { Link } from "@tanstack/react-router";
import { GradeAppealReviewList, type GradeAppealReviewSource } from "@cbpupsis/ui/grade-appeals";
import { Breadcrumb } from "../../components/Breadcrumb";
import { DashboardLayout } from "../dashboard/DashboardLayout";
import { facultyGradeAppealSource } from "./dataSource";

/**
 * US-FORM-002: the faculty member's grade appeals, on the sections they teach. They approve or
 * reject each Pending Faculty appeal; a rejection needs remarks. An approval never changes the
 * mark: the API's notice says to file a Correction of Entry, and the page links to it.
 */
export function FacultyGradeAppealsPage({
  dataSource = facultyGradeAppealSource,
}: {
  dataSource?: GradeAppealReviewSource;
}) {
  return (
    <DashboardLayout>
      <div className="min-w-0 space-y-6 px-4 py-8 sm:px-8">
        <header>
          <Breadcrumb items={[{ label: "Forms & Requests" }, { label: "Grade appeals" }]} />
          <h1 className="text-brand-maroon mt-2 text-3xl font-bold">Grade appeals</h1>
          <p className="text-brand-muted mt-2 max-w-2xl text-sm">
            Appeals your students filed on the sections you teach. Approve or reject each one; a
            rejection needs remarks. An appeal you do not act on goes to the Department Chair.
          </p>
        </header>
        <GradeAppealReviewList
          source={dataSource}
          decider
          canDecide={(appeal) => appeal.status === "PENDING_FACULTY"}
          label="Grade appeals on your sections"
          emptyText="No grade appeals on your sections."
          afterApproval={
            <Link to="/grade-corrections" className="text-brand-maroon font-semibold underline">
              File a Correction of Entry
            </Link>
          }
        />
      </div>
    </DashboardLayout>
  );
}
