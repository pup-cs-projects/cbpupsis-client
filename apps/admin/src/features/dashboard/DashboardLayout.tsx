import { routerLegalLink, SignOutButton } from "@cbpupsis/account";
import {
  DashboardIcon,
  DashboardProfileCard,
  DashboardLayout as PortalDashboardLayout,
} from "@cbpupsis/ui";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { useMe } from "../sign-in/useAdminAuth";
import { isReviewerRole } from "../enrollment-requests/reviewRules";
import { canReadRecordsRequests } from "../records-requests/access";
import { isCatalogRole } from "../catalog/catalogUi";
import { hasReportTab } from "../reports/access";
import { canManageFees } from "../fee-structures/access";
import { canReadEvaluationResults } from "../evaluation-results/access";
import { canReadGradeAppeals } from "../grade-appeals/access";
import { canReadCalendar } from "../academic-calendar/access";
import { canReadStandingAppeals } from "../standing-appeals/access";
import { canReadShiftRequests } from "../shift-requests/access";
import { useProfile } from "./queries";

/** Portal navigation and account wiring, separate from the dashboard page like student. */
export function DashboardLayout({ children }: { children: ReactNode }) {
  const me = useMe();
  const profile = useProfile(me.isSuccess);
  const name = profile.data?.full_name?.trim() || profile.data?.display_name?.trim() || "Admin";
  const settingsLink =
    "focus-visible:outline-brand-gold! flex min-h-11 items-center py-2.5 pr-4 pl-12 text-sm text-white/85 hover:bg-white/10";

  return (
    <PortalDashboardLayout
      portal="Admin"
      legalLink={routerLegalLink}
      homeLink={(className, children) => (
        <Link to="/dashboard" className={className}>
          {children}
        </Link>
      )}
      navigation={[
        // The shared layout already renders the "Dashboard" link above these sections, as the
        // student and faculty sidebars do; a separate Home section would duplicate it.
        {
          label: "Users",
          icon: <DashboardIcon name="users" />,
          children: [{ label: "User Management" }],
        },
        {
          label: "Academics",
          icon: <DashboardIcon name="mail" />,
          children: [
            canReadCalendar(me.data?.position)
              ? {
                  label: "Calendar",
                  content: (
                    <Link to="/academic-calendar" className={settingsLink}>
                      Calendar
                    </Link>
                  ),
                }
              : { label: "Calendar" },
            // Chair, Dean, and Registrar hold ReadRecordsRequest; Finance never sees the link.
            ...(canReadRecordsRequests(me.data?.position)
              ? [
                  {
                    label: "Records requests",
                    content: (
                      <Link to="/records-requests" className={settingsLink}>
                        Records requests
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(isCatalogRole(me.data?.position)
              ? [
                  {
                    label: "Courses",
                    content: (
                      <Link to="/catalog" className={settingsLink}>
                        Courses
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(me.data?.position === "dean"
              ? [
                  {
                    label: "Inc completions",
                    content: (
                      <Link to="/incomplete-completions" className={settingsLink}>
                        Inc completions
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(isReviewerRole(me.data?.position)
              ? [
                  {
                    label: "Enrollment requests",
                    content: (
                      <Link
                        to="/enrollment-requests"
                        className={settingsLink + " aria-[current=page]:bg-white/15"}
                      >
                        Enrollment requests
                      </Link>
                    ),
                  },
                ]
              : []),
            // Chair, Dean, and Registrar read standing appeals; Finance never sees the link.
            ...(canReadStandingAppeals(me.data?.position)
              ? [
                  {
                    label: "Standing appeals",
                    content: (
                      <Link to="/standing-appeals" className={settingsLink}>
                        Standing appeals
                      </Link>
                    ),
                  },
                ]
              : []),
            // Chair, Dean, and Registrar read escalated grade appeals (ReadGradeAppeal).
            ...(canReadGradeAppeals(me.data?.position)
              ? [
                  {
                    label: "Grade appeals",
                    content: (
                      <Link to="/grade-appeals" className={settingsLink}>
                        Grade appeals
                      </Link>
                    ),
                  },
                ]
              : []),
            // Chair, Dean, and Registrar hold ReadShiftRequest; other roles never see the link.
            ...(canReadShiftRequests(me.data?.position)
              ? [
                  {
                    label: "Shift requests",
                    content: (
                      <Link to="/shift-requests" className={settingsLink}>
                        Shift requests
                      </Link>
                    ),
                  },
                ]
              : []),
          ],
        },
        {
          label: "Reports",
          icon: <DashboardIcon name="briefcase" />,
          children: [
            { label: "User Management" },
            hasReportTab(me.data?.position, "enrollment")
              ? {
                  label: "Enrollment",
                  content: (
                    <Link to="/reports" className={settingsLink}>
                      Enrollment
                    </Link>
                  ),
                }
              : { label: "Enrollment" },
            ...(hasReportTab(me.data?.position, "academic")
              ? [
                  {
                    label: "Academic",
                    content: (
                      <Link to="/reports" search={{ tab: "academic" }} className={settingsLink}>
                        Academic
                      </Link>
                    ),
                  },
                ]
              : []),
            // Chair and Dean only: Registrar and Finance never see the item (US-FORM-001).
            ...(canReadEvaluationResults(me.data?.position)
              ? [
                  {
                    label: "Evaluation results",
                    content: (
                      <Link to="/evaluation-results" className={settingsLink}>
                        Evaluation results
                      </Link>
                    ),
                  },
                ]
              : []),
            hasReportTab(me.data?.position, "financial")
              ? {
                  label: "Financial",
                  content: (
                    <Link to="/reports" search={{ tab: "financial" }} className={settingsLink}>
                      Financial
                    </Link>
                  ),
                }
              : { label: "Financial" },
            { label: "System Health" },
          ],
        },
        ...(["chairperson", "dean", "registrar"].includes(me.data?.position ?? "")
          ? [
              {
                label: "Grade corrections",
                icon: <DashboardIcon name="briefcase" />,
                children: [
                  {
                    label: "Correction of Entry",
                    content: (
                      <Link to="/grade-corrections" className={settingsLink}>
                        Correction of Entry
                      </Link>
                    ),
                  },
                ],
              },
            ]
          : []),
        // Finance alone holds ManageFeeStructure; Registrar, Dean, and Chair never see the link.
        ...(canManageFees(me.data?.position)
          ? [
              {
                label: "Financial",
                icon: <DashboardIcon name="briefcase" />,
                children: [
                  {
                    label: "Fee structure",
                    content: (
                      <Link to="/fee-structures" className={settingsLink}>
                        Fee structure
                      </Link>
                    ),
                  },
                ],
              },
            ]
          : []),
        {
          label: "Settings",
          icon: <DashboardIcon name="settings" />,
          children: [
            {
              label: "Change Password",
              content: (
                <Link to="/change-password" className={settingsLink}>
                  Change Password
                </Link>
              ),
            },
          ],
        },
      ]}
      account={(expanded) => (
        <DashboardProfileCard
          expanded={expanded}
          name={name}
          email={profile.data?.email ?? me.data?.email}
          loading={me.isPending || (me.isSuccess && profile.isPending)}
          error={profile.isError}
          onRetry={() => void profile.refetch()}
          signOut={
            <SignOutButton className="focus-visible:outline-brand-gold! grid size-11 shrink-0 place-items-center rounded-lg text-white hover:bg-white/10">
              <DashboardIcon name="signout" />
              <span className="sr-only">Sign out</span>
            </SignOutButton>
          }
        />
      )}
    >
      {children}
    </PortalDashboardLayout>
  );
}
