import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { createSuperadminBackupsApi, formatBytes, isRestoreFinished } from "./superadmin";

const api = createSuperadminBackupsApi(createApiClient("http://api.test/api/v1"));
const BACKUP = "70000000-0000-4000-8000-000000000001";
const ACTOR = "6f1c1e8e-0000-4000-8000-000000000004";

const backup = {
  id: BACKUP,
  createdAt: "2026-12-04T18:00:00Z",
  sizeBytes: 52_428_800,
  type: "scheduled",
  checksumVerified: true,
  status: "completed",
  restoreStatus: null,
};

const receipt = {
  backup_id: BACKUP,
  status: "pending",
  requested_by: ACTOR,
  approved_by: null,
  requested_at: "2026-12-05T01:00:00Z",
};

const state = {
  backupId: BACKUP,
  status: "running",
  requestedBy: ACTOR,
  approvedBy: "6f1c1e8e-0000-4000-8000-000000000005",
  requestedAt: "2026-12-05T01:00:00Z",
  progress: { percent: 40, startedAt: "2026-12-05T01:05:00Z", completedAt: null },
  checksumVerified: true,
  errorCode: null,
  target: "restore-db/cbpupsis_restore",
};

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("superadmin backups API (US-ADM-001)", () => {
  it("AC-ADM-001.1: lists backups with size, type, and checksum result", async () => {
    const fetchMock = respond(200, { items: [backup], total: 1, retentionDays: 30 });
    await expect(api.list("token")).resolves.toEqual({
      items: [backup],
      total: 1,
      retentionDays: 30,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/superadmin/backups");
    expect(init.method).toBe("GET");
  });

  it("refuses a backup whose restore status is not a known state", async () => {
    respond(200, { items: [{ ...backup, restoreStatus: "queued" }], total: 1, retentionDays: 30 });
    await expect(api.list("token")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("AC-ADM-001.2: requests a restore with no body and reads the snake_case receipt", async () => {
    const fetchMock = respond(202, receipt);
    await expect(api.requestRestore("token", BACKUP)).resolves.toEqual({
      backupId: BACKUP,
      status: "pending",
      requestedBy: ACTOR,
      approvedBy: null,
      requestedAt: receipt.requested_at,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`http://api.test/api/v1/superadmin/backups/${BACKUP}/restore-requests`);
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
  });

  it("AC-ADM-001.3: an approval by the requester rejects with DUAL_AUTH_SAME_ACTOR", async () => {
    const fetchMock = respond(403, { code: "DUAL_AUTH_SAME_ACTOR", detail: "Same actor." });
    const error = await api.approveRestore("token", BACKUP).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: "DUAL_AUTH_SAME_ACTOR" });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      `http://api.test/api/v1/superadmin/backups/${BACKUP}/restore-requests/approve`,
    );
  });

  it("AC-ADM-001.6: reads the restore status and progress", async () => {
    respond(200, state);
    await expect(api.restoreStatus("token", BACKUP)).resolves.toEqual(state);
  });

  it("reads no restore as null on 404", async () => {
    respond(404, { code: "RESTORE_REQUEST_NOT_FOUND", detail: "No restore." });
    await expect(api.restoreStatus("token", BACKUP)).resolves.toBeNull();
  });

  it("refuses a progress percent outside 0 to 100", async () => {
    respond(200, { ...state, progress: { ...state.progress, percent: 101 } });
    await expect(api.restoreStatus("token", BACKUP)).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });
});

describe("formatBytes", () => {
  it.each([
    [0, "0 B"],
    [1023, "1023 B"],
    [1536, "1.5 KB"],
    [1_048_576, "1 MB"],
    [52_428_800, "50 MB"],
    [3_221_225_472, "3 GB"],
  ])("formats %d bytes as %s", (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });
});

describe("isRestoreFinished", () => {
  it("is true only for succeeded and failed", () => {
    expect(isRestoreFinished("succeeded")).toBe(true);
    expect(isRestoreFinished("failed")).toBe(true);
    expect(isRestoreFinished("running")).toBe(false);
    expect(isRestoreFinished(null)).toBe(false);
  });
});
