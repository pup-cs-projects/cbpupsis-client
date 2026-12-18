import { routerLegalLink, SignOutButton } from "@cbpupsis/account";
import { LegalLinks } from "@cbpupsis/ui";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { AlertBanner } from "../features/monitoring/AlertBanner";
import "@cbpupsis/account/styles.css";

const navLink =
  "text-brand-maroon hover:bg-brand-maroon/10 aria-[current=page]:bg-brand-maroon inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm font-semibold aria-[current=page]:text-white";

/** The superadmin portal's frame: the header, its navigation, and the page's main region. */
export function SuperadminShell({ children }: { children: ReactNode }) {
  return (
    <div className="dashboard">
      <a className="skip-link" href="#dashboard-main">
        Skip to content
      </a>
      <header className="dashboard-header">
        <strong>CBPUPSIS · Superadmin Portal</strong>
        <SignOutButton className="secondary-button" />
      </header>
      <nav aria-label="Superadmin" className="border-brand-border/40 border-b px-4 py-2 sm:px-6">
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link to="/dashboard" className={navLink}>
              Dashboard
            </Link>
          </li>
          <li>
            <Link to="/monitoring" className={navLink}>
              Monitoring
            </Link>
          </li>
          <li>
            <Link to="/backups" className={navLink}>
              Backups
            </Link>
          </li>
          <li>
            <Link to="/users" className={navLink}>
              Users
            </Link>
          </li>
        </ul>
      </nav>
      <AlertBanner />
      <main id="dashboard-main" tabIndex={-1} className="min-w-0 px-4 pb-10 sm:px-6">
        {children}
      </main>
      <footer className="text-brand-footer-text border-brand-border/30 border-t px-4 py-2 text-xs font-semibold sm:px-6">
        <LegalLinks renderLink={routerLegalLink} />
      </footer>
    </div>
  );
}
