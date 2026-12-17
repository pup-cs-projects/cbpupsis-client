import * as parse from "../api/parse";

/**
 * An open hold the API lists when it refuses a form request: `details.holds` on 409
 * SHIFT_HOLD_OPEN (US-FORM-004) and 409 RECORDS_CLEARANCE_INCOMPLETE (US-FORM-005). Both send
 * the same camelCase shape: type, office, description, amountOutstanding, currency.
 */
export interface FormHold {
  /** "FINANCIAL", "ACADEMIC", ... as the API sends it. */
  type: string;
  /** The office that placed it, such as "Cashier". */
  office: string;
  description: string;
  /** What is still owed; null when nothing is owed or the API sent no figure. */
  amountOutstanding: number | null;
  currency: string;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function amount(value: unknown): number | null {
  const figure = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isFinite(figure) && figure > 0 ? figure : null;
}

function parseHold(value: unknown): FormHold {
  const raw = parse.record(value);
  return {
    type: text(raw.type) ?? "HOLD",
    // A hold must never vanish for want of a label.
    office: text(raw.office) ?? "Office not specified",
    description: text(raw.description) ?? "No details provided.",
    amountOutstanding: amount(raw.amountOutstanding),
    currency: text(raw.currency) ?? "PHP",
  };
}

/** The holds in an error's `details`, or an empty list when it carries none it can read. */
export function holdsFromDetails(details: Record<string, unknown> | undefined): FormHold[] {
  const holds = details?.holds;
  if (!Array.isArray(holds)) return [];
  const parsed: FormHold[] = [];
  for (const hold of holds) {
    try {
      parsed.push(parseHold(hold));
    } catch {
      // Skip a hold the API sent in a shape this page cannot read; the rest still show.
    }
  }
  return parsed;
}

/** "Cashier: Unpaid tuition (PHP 1,500.00 outstanding)". */
export function holdLabel(hold: FormHold): string {
  const owed =
    hold.amountOutstanding === null
      ? ""
      : ` (${hold.currency} ${hold.amountOutstanding.toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} outstanding)`;
  return `${hold.office}: ${hold.description}${owed}`;
}
