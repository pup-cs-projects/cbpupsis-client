import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  BACKUP_ERROR,
  formatBytes,
  type Backup,
  type RestoreState,
  type RestoreStatus,
} from "@cbpupsis/shared/backups";
import { ModalDialog } from "@cbpupsis/ui";
import { useId, useState } from "react";

import { SuperadminShell } from "../../app/SuperadminShell";
import { useMe } from "../sign-in/queries";
import { backupsDataSource, type BackupsDataSource } from "./dataSource";
import { useApproveRestore, useBackups, useRequestRestore, useRestoreState } from "./queries";

const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-brand-border/40 bg-white px-4 py-2 text-sm font-semibold hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " border-brand-maroon! bg-brand-maroon! text-white hover:bg-brand-maroon-dark!";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const alertText = "text-brand-maroon text-sm font-semibold";

/** The isolated database every restore writes into; production is never a target. */
const RESTORE_TARGET = "the isolated restore database";

/** The page's own words for each refusal, keyed by the API's error code. */
const REFUSALS: Record<string, string> = {
  [BACKUP_ERROR.sameActor]: "A different superadministrator must approve this restore.",
  [BACKUP_ERROR.checksumMismatch]: "This backup failed its integrity check. Nothing was restored.",
  [BACKUP_ERROR.targetForbidden]: "The restore target is production. Restore was blocked.",
  [BACKUP_ERROR.storageNotConfigured]:
    "Backup storage is not set up on the server yet, so nothing can be restored. Ask the system administrator to set it up.",
  [BACKUP_ERROR.superadminRequired]: "Only superadministrators can manage backups.",
};

const STATUS_LABELS: Record<RestoreStatus, string> = {
  pending: "Pending approval",
  approved: "Approved. The restore starts shortly.",
  running: "Restore running",
  succeeded: "Restore succeeded",
  failed: "Restore failed",
};

/** The sentence for a failed request: the page's own for a known code, else the API's. */
function refusalMessage(error: unknown): string {
  if (error instanceof ApiError && error.code && error.code in REFUSALS) {
    return REFUSALS[error.code]!;
  }
  return errorMessage(error);
}

function failureMessage(code: string | null): string {
  return (code && REFUSALS[code]) ?? "The restore stopped before it finished.";
}

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));

const typeLabel = (type: string) => type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, " ");

/** Superadmin: list backups, request a restore, approve another's request, follow it to the end. */
export function BackupsPage({
  dataSource = backupsDataSource,
}: {
  dataSource?: BackupsDataSource;
}) {
  const me = useMe();
  const backups = useBackups(dataSource);
  const [confirming, setConfirming] = useState<Backup | null>(null);
  const forbidden =
    backups.error instanceof ApiError && backups.error.code === BACKUP_ERROR.superadminRequired;

  return (
    <SuperadminShell>
      <div className="mx-auto max-w-[1200px] space-y-6">
        <header>
          <h1>Backups</h1>
          <p className="text-brand-muted max-w-2xl text-sm leading-relaxed">
            {backups.data
              ? `A backup is taken every day and kept for ${backups.data.retentionDays} days. `
              : "A backup is taken every day. "}
            A restore writes only into {RESTORE_TARGET} and starts after a second superadministrator
            approves it.
          </p>
        </header>

        {backups.isPending && (
          <p role="status" className={card}>
            Loading backups…
          </p>
        )}

        {backups.isError && (
          <div role="alert" className={card}>
            <p className={alertText}>
              {forbidden ? refusalMessage(backups.error) : "We could not load the backups."}
            </p>
            {!forbidden && <p className="mt-2 text-sm">{errorMessage(backups.error)}</p>}
            {!forbidden && (
              <button
                type="button"
                className={button + " mt-4"}
                onClick={() => void backups.refetch()}
              >
                Retry
              </button>
            )}
          </div>
        )}

        {backups.isSuccess && backups.data.items.length === 0 && (
          <p className={card}>
            No backups yet. The first one appears here after the daily backup runs.
          </p>
        )}

        {backups.isSuccess && backups.data.items.length > 0 && (
          <ul aria-label="Backups" className="grid gap-4">
            {backups.data.items.map((backup) => (
              <BackupCard
                key={backup.id}
                backup={backup}
                meId={me.data?.id}
                dataSource={dataSource}
                onRequest={() => setConfirming(backup)}
              />
            ))}
          </ul>
        )}
      </div>

      {confirming && (
        <RequestRestoreDialog
          backup={confirming}
          dataSource={dataSource}
          onClose={() => setConfirming(null)}
        />
      )}
    </SuperadminShell>
  );
}

function BackupCard({
  backup,
  meId,
  dataSource,
  onRequest,
}: {
  backup: Backup;
  /** The signed-in superadmin, to hide Approve from the one who asked. */
  meId: string | undefined;
  dataSource: BackupsDataSource;
  onRequest: () => void;
}) {
  const heading = useId();
  const created = formatDate(backup.createdAt);
  const restore = useRestoreState(dataSource, backup.id, backup.restoreStatus !== null);
  const status = restore.data?.status ?? backup.restoreStatus;

  return (
    <li className={card}>
      <article aria-labelledby={heading}>
        <h2 id={heading} className="text-brand-maroon text-base! font-bold">
          Backup from {created}
        </h2>
        <dl className="mt-3 grid grid-cols-1 gap-3 text-sm min-[420px]:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-brand-muted text-xs">Date</dt>
            <dd className="mt-1 font-semibold">
              <time dateTime={backup.createdAt}>{created}</time>
            </dd>
          </div>
          <div>
            <dt className="text-brand-muted text-xs">Size</dt>
            <dd className="mt-1 font-semibold">{formatBytes(backup.sizeBytes)}</dd>
          </div>
          <div>
            <dt className="text-brand-muted text-xs">Type</dt>
            <dd className="mt-1 font-semibold">{typeLabel(backup.type)}</dd>
          </div>
          <div>
            <dt className="text-brand-muted text-xs">Checksum</dt>
            <dd className="mt-1 font-semibold">
              {backup.checksumVerified ? "Checksum verified" : "Not verified"}
            </dd>
          </div>
        </dl>

        <div className="border-brand-border/25 mt-4 border-t pt-4">
          {status === null ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-brand-muted text-sm">No restore requested.</p>
              <button
                type="button"
                className={button}
                aria-label={`Request restore of the backup from ${created}`}
                onClick={onRequest}
              >
                Request restore
              </button>
            </div>
          ) : (
            <RestorePanel
              backupId={backup.id}
              created={created}
              status={status}
              state={restore.data ?? null}
              loadError={restore.isError ? restore.error : null}
              onRetry={() => void restore.refetch()}
              meId={meId}
              dataSource={dataSource}
            />
          )}
        </div>
      </article>
    </li>
  );
}

function RestorePanel({
  backupId,
  created,
  status,
  state,
  loadError,
  onRetry,
  meId,
  dataSource,
}: {
  backupId: string;
  created: string;
  status: RestoreStatus;
  state: RestoreState | null;
  loadError: unknown;
  onRetry: () => void;
  meId: string | undefined;
  dataSource: BackupsDataSource;
}) {
  const approve = useApproveRestore(dataSource, backupId);
  // Approve is for every superadmin but the one who asked; the API refuses them anyway.
  const canApprove =
    status === "pending" && state !== null && meId !== undefined && state.requestedBy !== meId;
  const ownRequest = status === "pending" && state !== null && state.requestedBy === meId;

  return (
    <div className="space-y-3 text-sm">
      <p role="status">
        <span className="text-brand-muted">Restore: </span>
        <strong>{STATUS_LABELS[status]}</strong>
        {status === "running" && state && <span> ({state.progress.percent}% done)</span>}
      </p>

      {status === "running" && state && (
        <progress
          className="accent-brand-maroon h-2 w-full"
          max={100}
          value={state.progress.percent}
          aria-label={`Restore progress for the backup from ${created}`}
        />
      )}

      {ownRequest && <p>Waiting for another superadministrator to approve your request.</p>}

      {status === "succeeded" && state && (
        <p>
          Restored into {RESTORE_TARGET}
          {state.target ? ` (${state.target})` : ""}
          {state.progress.completedAt ? ` on ${formatDate(state.progress.completedAt)}` : ""}.
        </p>
      )}

      {status === "failed" && state && (
        <p className={alertText}>{failureMessage(state.errorCode)}</p>
      )}

      {loadError !== null && (
        <div role="alert">
          <p className={alertText}>We could not load this restore. {errorMessage(loadError)}</p>
          <button type="button" className={button + " mt-2"} onClick={onRetry}>
            Retry<span className="sr-only"> loading the restore of the backup from {created}</span>
          </button>
        </div>
      )}

      {approve.isError && (
        <p role="alert" className={alertText}>
          {refusalMessage(approve.error)}
        </p>
      )}

      {canApprove && (
        <button
          type="button"
          className={primary}
          disabled={approve.isPending}
          aria-label={
            approve.isPending
              ? `Approving the restore of the backup from ${created}`
              : `Approve restore of the backup from ${created}`
          }
          onClick={() => approve.mutate()}
        >
          {approve.isPending ? "Approving…" : "Approve restore"}
        </button>
      )}
    </div>
  );
}

function RequestRestoreDialog({
  backup,
  dataSource,
  onClose,
}: {
  backup: Backup;
  dataSource: BackupsDataSource;
  onClose: () => void;
}) {
  const request = useRequestRestore(dataSource);
  const created = formatDate(backup.createdAt);

  return (
    <ModalDialog open title="Request a restore" busy={request.isPending} onClose={onClose}>
      <div className="mt-4 space-y-3 text-sm">
        <p>
          Backup: <strong>{created}</strong> ({formatBytes(backup.sizeBytes)},{" "}
          {typeLabel(backup.type).toLowerCase()})
        </p>
        <p>
          Target: <strong>{RESTORE_TARGET}</strong>. Production is never overwritten.
        </p>
        <p>A second superadministrator must approve this request before the restore starts.</p>
        {request.isError && (
          <p role="alert" className={alertText}>
            {refusalMessage(request.error)}
          </p>
        )}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          data-initial-focus
          className={button}
          disabled={request.isPending}
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          className={primary}
          disabled={request.isPending}
          onClick={() => request.mutate(backup.id, { onSuccess: onClose })}
        >
          {request.isPending ? "Requesting…" : "Request restore"}
        </button>
      </div>
    </ModalDialog>
  );
}
