import { ApiError, errorMessage } from "@cbpupsis/shared/api";

/** Helpers every reports tab shares (reportUi.tsx holds the widgets). */

export const OTHER_TERM = "__other__";
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TermOptionLike {
  id: string;
  label: string;
}

export const count = new Intl.NumberFormat("en-PH");

/** Saves a downloaded file under `filename` without leaving the page. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** What to tell the admin for a failed report call, branching on the API's `code`. */
export function reportErrorMessage(
  error: unknown,
  notFound = "We could not find that term. Choose another term, then generate the report again.",
): string {
  if (error instanceof ApiError) {
    if (error.code === "RESOURCE_NOT_FOUND" || error.status === 404) return notFound;
    if (error.code === "INVALID_INPUT" || error.status === 400 || error.status === 422)
      return `Check the filters, then generate the report again.${error.detail ? ` (${error.detail})` : ""}`;
  }
  return errorMessage(error);
}

export function isForbidden(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 403 || error.code === "AUTH_INSUFFICIENT_ROLE")
  );
}

export function isTyping(options: TermOptionLike[], pending: boolean, choice: string): boolean {
  return !pending && (options.length === 0 || choice === OTHER_TERM);
}

/** The term id the picker holds, or the message to show when it holds none or a bad one. */
export function pickedTerm(
  options: TermOptionLike[],
  pending: boolean,
  choice: string,
  typed: string,
): { id: string } | { error: string } {
  const id = (isTyping(options, pending, choice) ? typed : choice).trim();
  if (!id) return { error: "Choose a term." };
  if (!UUID.test(id)) return { error: "Enter the term ID exactly as the registrar gave it." };
  return { id };
}

export function termLabelOf(options: TermOptionLike[], id: string): string {
  return options.find((term) => term.id === id)?.label ?? id;
}
