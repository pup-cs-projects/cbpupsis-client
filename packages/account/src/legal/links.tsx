import type { RenderLegalLink } from "@cbpupsis/ui";
import { Link } from "@tanstack/react-router";

/** The legal links through the portal's router, so following one keeps the session in memory. */
export const routerLegalLink: RenderLegalLink = (to, className, children) => (
  <Link to={to} className={className}>
    {children}
  </Link>
);
