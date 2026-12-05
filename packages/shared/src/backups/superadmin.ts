import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import * as parse from "../api/parse";

// Hand-written until src/api/schema.gen.ts is regenerated from an API that serves the backup
// list and the restore status (US-ADM-001). The shapes follow the API's superadmin_ops schemas:
// BackupList, RestoreStatusRead (camelCase), and RestoreRequestRead (snake_case, as shipped).

/** A restore's states, in order. `failed` can follow any of the others. */
export const RESTORE_STATUSES = ["pending", "approved", "running", "succeeded", "failed"] as const;
export type RestoreStatus = (typeof RESTORE_STATUSES)[number];

/** One kept backup, as `GET /superadmin/backups` lists it (AC-ADM-001.1). */
export interface Backup {
  id: string;
  /** ISO 8601 instant. */
  createdAt: string;
  sizeBytes: number;
  /** `scheduled` for the daily job. */
  type: string;
  checksumVerified: boolean;
  status: string;
  /** The backup's restore state, or null when no restore was requested. */
  restoreStatus: RestoreStatus | null;
}

/** Every backup still kept, newest first. */
export interface BackupList {
  items: Backup[];
  total: number;
  retentionDays: number;
}

/** What the request and approve calls answer with. Read the state from `restoreStatus` instead. */
export interface RestoreRequestReceipt {
  backupId: string;
  status: string;
  requestedBy: string;
  approvedBy: string | null;
  requestedAt: string;
}

export interface RestoreProgress {
  /** 0 to 100. */
  percent: number;
  startedAt: string | null;
  completedAt: string | null;
}

/** A backup's restore request and its progress (AC-ADM-001.6). */
export interface RestoreState {
  backupId: string;
  status: RestoreStatus;
  /** The superadmin who asked. Approve is hidden from them; the API refuses them anyway. */
  requestedBy: string;
  approvedBy: string | null;
  requestedAt: string;
  progress: RestoreProgress;
  checksumVerified: boolean;
  /** Set when `status` is `failed`. */
  errorCode: string | null;
  /** `host/database` the restore writes into, never credentials. */
  target: string | null;
}

/** The refusal codes the backup endpoints answer with (ERROR-CODES.md). */
export const BACKUP_ERROR = {
  sameActor: "DUAL_AUTH_SAME_ACTOR",
  checksumMismatch: "BACKUP_CHECKSUM_MISMATCH",
  targetForbidden: "RESTORE_TARGET_FORBIDDEN",
  storageNotConfigured: "BACKUP_STORAGE_NOT_CONFIGURED",
  superadminRequired: "SUPERADMIN_ROLE_REQUIRED",
} as const;

/** True once a restore can change no more: it succeeded or failed. */
export function isRestoreFinished(status: RestoreStatus | null | undefined): boolean {
  return status === "succeeded" || status === "failed";
}

const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** A byte count as a person reads it, in powers of 1024: 1536 is "1.5 KB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 ? String(value) : value.toFixed(value < 10 ? 1 : 0);
  return `${text.replace(/\.0$/, "")} ${UNITS[unit]}`;
}

function percent(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100
    ? value
    : parse.invalid();
}

function restoreStatus(value: unknown): RestoreStatus {
  return parse.oneOf(value, RESTORE_STATUSES);
}

function parseBackup(value: unknown): Backup {
  const raw = parse.record(value);
  return {
    id: parse.string(raw.id),
    createdAt: parse.string(raw.createdAt),
    sizeBytes: parse.nonNegativeInteger(raw.sizeBytes),
    type: parse.string(raw.type),
    checksumVerified: parse.boolean(raw.checksumVerified),
    status: parse.string(raw.status),
    restoreStatus:
      raw.restoreStatus === undefined || raw.restoreStatus === null
        ? null
        : restoreStatus(raw.restoreStatus),
  };
}

function parseBackupList(value: unknown): BackupList {
  const raw = parse.record(value);
  return {
    items: parse.array(raw.items).map(parseBackup),
    total: parse.nonNegativeInteger(raw.total),
    retentionDays: parse.nonNegativeInteger(raw.retentionDays),
  };
}

function parseReceipt(value: unknown): RestoreRequestReceipt {
  const raw = parse.record(value);
  return {
    backupId: parse.string(raw.backup_id),
    status: parse.string(raw.status),
    requestedBy: parse.string(raw.requested_by),
    approvedBy: parse.optionalString(raw.approved_by),
    requestedAt: parse.string(raw.requested_at),
  };
}

function parseRestoreState(value: unknown): RestoreState {
  const raw = parse.record(value);
  const progress = parse.record(raw.progress);
  return {
    backupId: parse.string(raw.backupId),
    status: restoreStatus(raw.status),
    requestedBy: parse.string(raw.requestedBy),
    approvedBy: parse.optionalString(raw.approvedBy),
    requestedAt: parse.string(raw.requestedAt),
    progress: {
      percent: percent(progress.percent),
      startedAt: parse.optionalString(progress.startedAt),
      completedAt: parse.optionalString(progress.completedAt),
    },
    checksumVerified: parse.boolean(raw.checksumVerified),
    errorCode: parse.optionalString(raw.errorCode),
    target: parse.optionalString(raw.target),
  };
}

/** The Superadmin backup endpoints (US-ADM-001). An Admin session gets 403 SUPERADMIN_ROLE_REQUIRED. */
export function createSuperadminBackupsApi(client: ApiClient) {
  const restorePath = (backupId: string) =>
    `/superadmin/backups/${encodeURIComponent(backupId)}/restore-requests`;
  return {
    async list(accessToken: string, signal?: AbortSignal): Promise<BackupList> {
      const data = await client.request("/superadmin/backups", {
        method: "GET",
        accessToken,
        signal,
      });
      return parseBackupList(data);
    },

    /** 202 with the request saved as pending (AC-ADM-001.2); 409 when one already exists. */
    async requestRestore(accessToken: string, backupId: string): Promise<RestoreRequestReceipt> {
      return parseReceipt(
        await client.request(restorePath(backupId), { method: "POST", accessToken }),
      );
    },

    /** A second superadmin's approval; the requester gets 403 DUAL_AUTH_SAME_ACTOR (AC-ADM-001.3). */
    async approveRestore(accessToken: string, backupId: string): Promise<RestoreRequestReceipt> {
      return parseReceipt(
        await client.request(`${restorePath(backupId)}/approve`, { method: "POST", accessToken }),
      );
    },

    /** The restore's state and progress, or null when no restore was requested (404). */
    async restoreStatus(
      accessToken: string,
      backupId: string,
      signal?: AbortSignal,
    ): Promise<RestoreState | null> {
      try {
        const data = await client.request(restorePath(backupId), {
          method: "GET",
          accessToken,
          signal,
        });
        return parseRestoreState(data);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  };
}

export type SuperadminBackupsApi = ReturnType<typeof createSuperadminBackupsApi>;
