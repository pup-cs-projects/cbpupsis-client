import { createPortalRouter } from "@cbpupsis/account";
import { createRoute, redirect, useParams, type RouterHistory } from "@tanstack/react-router";

import { AccountPage } from "../features/account/AccountPage";
import { PayCancelReturn, PayPage, PaySuccessReturn } from "../features/account/PayPage";
import { HomePage } from "../features/dashboard/HomePage";
import { AddDropPage } from "../features/enrollment/AddDropPage";
import { CertificatePage } from "../features/enrollment/CertificatePage";
import { EnrollmentPage } from "../features/enrollment/EnrollmentPage";
import { CalendarPage } from "../features/calendar/CalendarPage";
import { EvaluationsPage } from "../features/evaluations/EvaluationsPage";
import { GradeAppealPage } from "../features/forms/GradeAppealPage";
import { parseGradeAppealSearch } from "../features/forms/useGradeAppeals";
import { RecordsRequestPage } from "../features/forms/RecordsRequestPage";
import { ShiftRequestPage } from "../features/forms/ShiftRequestPage";
import { GradesPage } from "../features/grades/GradesPage";
import { PetitionsPage } from "../features/petitions/PetitionsPage";
import { ProfilePage } from "../features/profile/ProfilePage";
import { GoogleCalendarCallbackPage } from "../features/schedule/GoogleCalendarCallbackPage";
import { SchedulePage } from "../features/schedule/SchedulePage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { SignInPage } from "../features/sign-in/SignInPage";
import { StandingPage } from "../features/standing/StandingPage";
import { VerifyCertificatePage } from "../features/verify/VerifyCertificatePage";
import { account } from "../lib/auth";

/** Tests pass a memory history; the app uses the browser's. */
export function createAppRouter(history?: RouterHistory) {
  return createPortalRouter({
    config: account,
    signIn: SignInPage,
    dashboard: HomePage,
    history,
    extraRoutes: (rootRoute) => [
      // Public handoff page: it scrubs OAuth parameters and explains an expired SIS session.
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/calendar/google/callback",
        component: GoogleCalendarCallbackPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/profile",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: ProfilePage,
      }),
      // Account preferences and password management, opened from the account menu. The shared
      // /change-password route stays as the temporary-password step the API sends people to.
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/settings",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: SettingsPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/schedule",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: SchedulePage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/account",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: AccountPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/account/pay",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: PayPage,
      }),
      // Where the payment gateway sends the student back to (the API's XENDIT_SUCCESS_RETURN_URL
      // and XENDIT_CANCEL_RETURN_URL, http://localhost:3000/payments/success and /cancel in
      // development). A student whose session ended on the trip signs in first.
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/payments/success",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: PaySuccessReturn,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/payments/cancel",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: PayCancelReturn,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/grades",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: GradesPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/calendar",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: CalendarPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/standing",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: StandingPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/forms/grade-appeal",
        validateSearch: parseGradeAppealSearch,
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: GradeAppealPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/petitions",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: PetitionsPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/forms/shift",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: ShiftRequestPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/enrollment/add-drop",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: AddDropPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/enrollment",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: EnrollmentPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/enrollment/certificate",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: CertificatePage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/evaluations",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: EvaluationsPage,
      }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/forms/records",
        beforeLoad: () => {
          if (!account.session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: RecordsRequestPage,
      }),
      // Public: anyone checks a printed certificate by its token, signed in or not.
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/verify/$token",
        component: function VerifyRoute() {
          const { token } = useParams({ strict: false });
          return <VerifyCertificatePage token={token ?? ""} />;
        },
      }),
    ],
  });
}

export const router = createAppRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
