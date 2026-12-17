import type { ErrorFilters } from "@cbpupsis/shared/monitoring";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { MonitoringDataSource } from "./dataSource";

/** How often the summary and the alerts are read again. */
export const REFRESH_MS = 60_000;

/** Error log entries on one page. */
export const ERROR_PAGE_SIZE = 25;

export const monitoringKeys = {
  all: ["monitoring"] as const,
  summary: () => [...monitoringKeys.all, "summary"] as const,
  errors: (filters: ErrorFilters, offset: number) =>
    [...monitoringKeys.all, "errors", filters, offset] as const,
  alerts: () => [...monitoringKeys.all, "alerts"] as const,
};

/** AC-ADM-003.1: refreshed every 60 seconds. */
export function useHealthSummary(dataSource: MonitoringDataSource) {
  return useQuery({
    queryKey: monitoringKeys.summary(),
    queryFn: ({ signal }) => dataSource.summary(signal),
    refetchInterval: REFRESH_MS,
    retry: false,
  });
}

export function useErrorLog(
  dataSource: MonitoringDataSource,
  filters: ErrorFilters,
  offset: number,
) {
  return useQuery({
    queryKey: monitoringKeys.errors(filters, offset),
    queryFn: ({ signal }) => dataSource.errors(filters, { limit: ERROR_PAGE_SIZE, offset }, signal),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** Active and recent alerts. The banner and the page share this one query. */
export function useAlerts(dataSource: MonitoringDataSource) {
  return useQuery({
    queryKey: monitoringKeys.alerts(),
    queryFn: ({ signal }) => dataSource.alerts(signal),
    refetchInterval: REFRESH_MS,
    retry: false,
  });
}
