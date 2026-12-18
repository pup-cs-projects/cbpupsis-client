import { privacyNotice } from "./content/privacy";
import { LegalPage, type LegalPageProps } from "./LegalPage";

/** The Privacy Notice (RA 10173, Sections 16 and 18), the same text in every portal at /privacy. */
export function PrivacyNotice(props: LegalPageProps) {
  return <LegalPage document={privacyNotice} {...props} />;
}
