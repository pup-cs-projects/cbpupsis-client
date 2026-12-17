/** "2026-12-17" as "December 17, 2026", the same on every machine. */
export function formatLegalDate(iso: string) {
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
}
