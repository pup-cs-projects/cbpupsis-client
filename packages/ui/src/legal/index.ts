// The public legal pages every portal serves at /privacy and /terms, and the links to them.
export { DPO_EMAIL, ICTO_EMAIL, privacyNotice } from "./content/privacy";
export { termsOfUse } from "./content/terms";
export type { LegalDocument, LegalSection } from "./content/types";
export { formatLegalDate } from "./format";
export { LegalLinks } from "./LegalLinks";
export { LegalPage, type LegalPageProps } from "./LegalPage";
export { plainLegalLink, type LegalPath, type RenderLegalLink } from "./links";
export { PrivacyNotice } from "./PrivacyNotice";
export { TermsOfUse } from "./TermsOfUse";
