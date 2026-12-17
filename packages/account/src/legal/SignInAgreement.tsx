import { Link } from "@tanstack/react-router";

/**
 * The line under every sign-in button. Signing in is the agreement, so both documents are one
 * step away before it. `className` lets a portal match its card (the student card is darker).
 */
export function SignInAgreement({
  className = "",
  linkClassName = "text-brand-maroon-dark font-semibold underline underline-offset-2",
}: {
  className?: string;
  linkClassName?: string;
}) {
  return (
    <p className={`sign-in-agreement ${className}`.trim()}>
      By signing in, you agree to the{" "}
      <Link to="/terms" className={linkClassName}>
        Terms of Use
      </Link>{" "}
      and the{" "}
      <Link to="/privacy" className={linkClassName}>
        Privacy Notice
      </Link>
      .
    </p>
  );
}
