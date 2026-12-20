/**
 * The idle sign-out (FR1): the API ends a session after this much inactivity, for every role.
 *
 * This is the API's default (SESSION_IDLE_TIMEOUT_MINUTES, 15), used until a sign-in or refresh
 * answer gives its configured value (`idleTimeoutSeconds`).
 */
export const IDLE_TIMEOUT_MS = 15 * 60_000;

/** How long before the sign-out the warning appears (FR1: five minutes). */
export const IDLE_WARNING_MS = 5 * 60_000;

/** How long the warning shows for a timeout: five minutes, or half of one shorter than ten. */
export function idleWarningMs(timeoutMs: number): number {
  return Math.min(IDLE_WARNING_MS, timeoutMs / 2);
}

export type IdleState =
  { phase: "active"; warnAt: number } | { phase: "warning"; endsAt: number } | { phase: "ended" };

/** Where a session stands, given when the API last saw it active and the time now (epoch ms). */
export function idleState(
  lastActivity: number,
  now: number,
  timeoutMs: number = IDLE_TIMEOUT_MS,
): IdleState {
  const endsAt = lastActivity + timeoutMs;
  const warnAt = endsAt - idleWarningMs(timeoutMs);
  if (now >= endsAt) return { phase: "ended" };
  if (now >= warnAt) return { phase: "warning", endsAt };
  return { phase: "active", warnAt };
}
