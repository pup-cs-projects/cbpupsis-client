import { plainLegalLink, type RenderLegalLink } from "./links";

/** "Privacy Notice" and "Terms of Use", for the footer of every sign-in page and signed-in layout. */
export function LegalLinks({
  className = "",
  linkClassName = "inline-flex min-h-11 items-center rounded-sm hover:underline",
  renderLink = plainLegalLink,
}: {
  className?: string;
  linkClassName?: string;
  renderLink?: RenderLegalLink;
}) {
  return (
    <nav aria-label="Legal" className={className}>
      <ul className="flex flex-wrap gap-x-6 gap-y-1">
        <li>{renderLink("/privacy", linkClassName, "Privacy Notice")}</li>
        <li>{renderLink("/terms", linkClassName, "Terms of Use")}</li>
      </ul>
    </nav>
  );
}
