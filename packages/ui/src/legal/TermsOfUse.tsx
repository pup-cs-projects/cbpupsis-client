import { termsOfUse } from "./content/terms";
import { LegalPage, type LegalPageProps } from "./LegalPage";

/** The Terms of Use, the same text in every portal at /terms. */
export function TermsOfUse(props: LegalPageProps) {
  return <LegalPage document={termsOfUse} {...props} />;
}
