export { keepSessionAlive, type MfaChallenge, type MfaMethod, type Role } from "./common";
export {
  createSession,
  type Session,
  type SessionEvent,
  type SessionOptions,
  type Tokens,
} from "./session";
export { parseProvisioningUri, type TotpSetup } from "./totp";
export { IDLE_TIMEOUT_MS, IDLE_WARNING_MS, idleState, idleWarningMs, type IdleState } from "./idle";
export { minutesText, NOTICES } from "./notices";
export {
  CHANGE_PASSWORD_POLICY,
  CHARACTER_RULES,
  changePassword,
  checkPassword,
  createPasswordApi,
  meetsPolicy,
  resetLinkProblem,
  type CharacterRule,
  type PasswordApi,
  type PasswordCheck,
  type PasswordPolicy,
  type PasswordRule,
} from "./password";
export {
  createStudentAuthApi,
  type StudentAuthApi,
  type StudentCredentials,
  type StudentProfile,
} from "./student";
export {
  createFacultyAuthApi,
  type FacultyAuthApi,
  type FacultyCredentials,
  type FacultyProfile,
  type FacultySecondFactor,
} from "./faculty";
export {
  ADMIN_POSITIONS,
  createAdminAuthApi,
  type AdminAuthApi,
  type AdminChallenge,
  type AdminCredentials,
  type AdminPosition,
  type AdminProfile,
  type AdminSecondFactor,
  type WebAuthnJson,
} from "./admin";
export {
  createSuperadminAuthApi,
  type SuperadminAuthApi,
  type SuperadminCredentials,
  type SuperadminProfile,
} from "./superadmin";

export { createProfileApi, type UserProfile } from "./profile";
