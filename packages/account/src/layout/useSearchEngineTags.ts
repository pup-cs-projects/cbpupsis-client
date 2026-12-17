import { useRouterState } from "@tanstack/react-router";
import { useEffect, useReducer } from "react";

import { useAccount } from "../context";

/** What a signed-in page tells search engines: never list it, never follow its links. */
export const SIGNED_IN_ROBOTS = "noindex, nofollow";

/** The pages a search engine may list. Only the student portal's index.html allows any. */
const PUBLIC_PATHS = new Set(["/", "/privacy", "/terms"]);

/**
 * Keep the search engine tags in index.html true for the page showing (FR-008).
 *
 * - `<meta name="robots">` says `noindex, nofollow` while someone is signed in, and goes back
 *   to the portal's own value (index.html's) after sign-out.
 * - `<link rel="canonical">`, which only the student portal has, names the public page showing,
 *   so /privacy and /terms are not read as copies of sign-in.
 */
export function useSearchEngineTags() {
  const { session } = useAccount();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [, sessionChanged] = useReducer((count: number) => count + 1, 0);
  useEffect(() => session.subscribe(() => sessionChanged()), [session]);
  const signedIn = session.isSignedIn();

  useEffect(() => {
    const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (robots) {
      robots.dataset.portalValue ??= robots.content;
      robots.content = signedIn ? SIGNED_IN_ROBOTS : robots.dataset.portalValue;
    }

    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.dataset.siteUrl ??= new URL(canonical.href).origin;
      const path = PUBLIC_PATHS.has(pathname) ? pathname : "/";
      canonical.href = new URL(path, canonical.dataset.siteUrl).href;
    }
  }, [signedIn, pathname]);
}
