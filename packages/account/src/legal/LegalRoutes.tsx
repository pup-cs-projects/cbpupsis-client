import { PrivacyNotice, TermsOfUse } from "@cbpupsis/ui";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";

import { useAccount } from "../context";
import { routerLegalLink } from "./links";

const backClass =
  "text-brand-maroon hover:bg-brand-maroon/10 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold";

/** Back to where the person came from: the dashboard once signed in, sign-in before. */
function BackLink() {
  const { session } = useAccount();
  return session.isSignedIn() ? (
    <Link to="/dashboard" className={backClass}>
      Back to dashboard
    </Link>
  ) : (
    <Link to="/" className={backClass}>
      Back to sign in
    </Link>
  );
}

/** Name the tab after the page while it shows, then put the portal's own title back. */
function usePageTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | CBPUPSIS`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

/** /privacy in every portal. Open to anyone, signed in or not. */
export function PrivacyRoute() {
  const { portalName } = useAccount();
  usePageTitle("Privacy Notice");
  return (
    <PrivacyNotice portalName={portalName} backLink={<BackLink />} renderLink={routerLegalLink} />
  );
}

/** /terms in every portal. Open to anyone, signed in or not. */
export function TermsRoute() {
  const { portalName } = useAccount();
  usePageTitle("Terms of Use");
  return (
    <TermsOfUse portalName={portalName} backLink={<BackLink />} renderLink={routerLegalLink} />
  );
}
