import type { Session } from "@cbpupsis/shared/auth";
import { termLabel, type AdminFeeApi } from "@cbpupsis/shared/fees";
import {
  createAdminReportsApi,
  type AdminReportsApi,
  type CollectionsReportFilters,
  type FinancialExportFormat,
  type RevenueReportFilters,
} from "@cbpupsis/shared/reports";
import { apiClient, feeApi, session } from "../../lib/auth";
import type { TermOption } from "./dataSource";

/**
 * What the Financial tab needs, so tests can hand it a fake without touching HTTP. Finance cannot
 * read the add/drop queue the other tabs take terms from, so its term list comes from
 * `GET /admin/fee-structures/options`, which Finance alone may call (current term first).
 */
export function createFinancialReportsSource(
  reports: AdminReportsApi,
  fees: Pick<AdminFeeApi, "options">,
  auth: Pick<Session, "authorized">,
) {
  return {
    terms: async (signal?: AbortSignal): Promise<TermOption[]> => {
      const options = await auth.authorized((token) => fees.options(token, signal));
      return options.terms.map((term) => ({ id: term.id, label: termLabel(term) }));
    },
    collections: (filters: CollectionsReportFilters, signal?: AbortSignal) =>
      auth.authorized((token) => reports.collections(token, filters, signal)),
    exportCollections: (filters: CollectionsReportFilters, format: FinancialExportFormat) =>
      auth.authorized((token) => reports.exportCollections(token, filters, format)),
    revenue: (filters: RevenueReportFilters, signal?: AbortSignal) =>
      auth.authorized((token) => reports.revenue(token, filters, signal)),
    exportRevenue: (filters: RevenueReportFilters, format: FinancialExportFormat) =>
      auth.authorized((token) => reports.exportRevenue(token, filters, format)),
  };
}

export type FinancialReportsSource = ReturnType<typeof createFinancialReportsSource>;

export const financialReportsSource = createFinancialReportsSource(
  createAdminReportsApi(apiClient),
  feeApi,
  session,
);
