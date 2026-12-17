import { createPortalRouter } from "@cbpupsis/account";
import { createRoute, redirect, type RouterHistory } from "@tanstack/react-router";

import { BackupsPage } from "../features/backups/BackupsPage";
import { HomePage } from "../features/dashboard/HomePage";
import { MonitoringPage } from "../features/monitoring/MonitoringPage";
import { SignInPage } from "../features/sign-in/SignInPage";
import { account, session } from "../lib/auth";

/** Tests pass a memory history; the app uses the browser's. */
export function createAppRouter(history?: RouterHistory) {
  return createPortalRouter({
    config: account,
    signIn: SignInPage,
    dashboard: HomePage,
    extraRoutes: (rootRoute) => [
      // System health (US-ADM-003) is Superadmin only (AC-ADM-003.6): no admin app has it.
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/monitoring",
        beforeLoad: () => {
          if (!session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: MonitoringPage,
      }),
      // Backups live only in this portal: no admin app (Chair, Dean, Registrar, Finance) has
      // the route or the nav item (AC-ADM-001.7).
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/backups",
        beforeLoad: () => {
          if (!session.isSignedIn()) throw redirect({ to: "/" });
        },
        component: BackupsPage,
      }),
    ],
    history,
  });
}

export const router = createAppRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
