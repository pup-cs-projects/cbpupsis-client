import type { ReactNode } from "react";

/** The two legal pages every portal serves, open to anyone. */
export type LegalPath = "/privacy" | "/terms";

/**
 * Draws one link. Portals pass their router's Link so the page changes without a reload; the
 * default is a plain anchor, for screens that render outside a router.
 */
export type RenderLegalLink = (to: LegalPath, className: string, children: ReactNode) => ReactNode;

export const plainLegalLink: RenderLegalLink = (to, className, children) => (
  <a href={to} className={className}>
    {children}
  </a>
);
