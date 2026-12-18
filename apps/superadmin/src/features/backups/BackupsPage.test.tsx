import { mockApi } from "@cbpupsis/account/testing";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const BACKUP = "70000000-0000-4000-8000-000000000001";
const OLDER = "70000000-0000-4000-8000-000000000002";
const OTHER_SUPERADMIN = "6f1c1e8e-0000-4000-8000-000000000005";
const LIST = "GET /superadmin/backups";
const RESTORE = `/superadmin/backups/${BACKUP}/restore-requests`;

const SAME_ACTOR = "A different superadministrator must approve this restore.";
const CHECKSUM = "This backup failed its integrity check. Nothing was restored.";
const PRODUCTION = "The restore target is production. Restore was blocked.";

const backup = {
  id: BACKUP,
  createdAt: "2026-12-04T18:00:00Z",
  sizeBytes: 52_428_800,
  type: "scheduled",
  checksumVerified: true,
  status: "completed",
  restoreStatus: null as string | null,
};

const older = {
  ...backup,
  id: OLDER,
  createdAt: "2026-12-03T18:00:00Z",
  sizeBytes: 1536,
  checksumVerified: false,
};

function listOf(...items: (typeof backup)[]) {
  return { status: 200, body: { items, total: items.length, retentionDays: 30 } };
}

function restoreState(
  status: string,
  overrides: Partial<{ requestedBy: string; percent: number; errorCode: string | null }> = {},
) {
  return {
    status: 200,
    body: {
      backupId: BACKUP,
      status,
      requestedBy: overrides.requestedBy ?? OTHER_SUPERADMIN,
      approvedBy: status === "pending" ? null : me.id,
      requestedAt: "2026-12-05T01:00:00Z",
      progress: {
        percent: overrides.percent ?? (status === "succeeded" ? 100 : 0),
        startedAt: status === "pending" || status === "approved" ? null : "2026-12-05T01:05:00Z",
        completedAt: status === "succeeded" || status === "failed" ? "2026-12-05T01:20:00Z" : null,
      },
      checksumVerified: status !== "failed",
      errorCode: overrides.errorCode ?? null,
      target: "restore-db/cbpupsis_restore",
    },
  };
}

const receipt = (status: string) => ({
  backup_id: BACKUP,
  status,
  requested_by: me.id,
  approved_by: status === "pending" ? null : OTHER_SUPERADMIN,
  requested_at: "2026-12-05T01:00:00Z",
});

/** The date as the page writes it, so the test does not depend on the ICU version. */
const shown = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(iso));

type Routes = Parameters<typeof mockApi>[0];

const dialogMethods = {
  showModal: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal"),
  close: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close"),
};

beforeEach(() => {
  // axe-core asks for a canvas context, which jsdom does not implement.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  // jsdom has no modal dialogs; opening one only needs the `open` attribute here.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      },
    },
    close: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.removeAttribute("open");
      },
    },
  });
});

afterEach(async () => {
  for (const name of ["showModal", "close"] as const) {
    const original = dialogMethods[name];
    if (original) Object.defineProperty(HTMLDialogElement.prototype, name, original);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
  await session.signOut();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Open /backups through the real router as the signed-in superadmin. */
function openPage(routes: Routes = {}, path = "/backups") {
  signInDirectly();
  const http = mockApi({
    "GET /superadmin/me": { status: 200, body: me },
    "POST /auth/superadmin/logout": { status: 204 },
    [LIST]: listOf(backup, older),
    ...routes,
  });
  const router = renderApp(path);
  return { ...http, router, user: userEvent.setup() };
}

/** Let the page's clocks run for `ms` of fake time. */
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("Backups page (US-ADM-001)", () => {
  it("AC-ADM-001.1: shows each backup's date, size, type, and checksum result as text", async () => {
    openPage();

    const list = await screen.findByRole("list", { name: "Backups" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards).toHaveLength(2);

    const newest = within(cards[0]!);
    expect(
      newest.getByRole("heading", { name: `Backup from ${shown(backup.createdAt)}` }),
    ).toBeInTheDocument();
    expect(newest.getByText("50 MB")).toBeInTheDocument();
    expect(newest.getByText("Scheduled")).toBeInTheDocument();
    expect(newest.getByText("Checksum verified")).toBeInTheDocument();

    const second = within(cards[1]!);
    expect(second.getByText("1.5 KB")).toBeInTheDocument();
    expect(second.getByText("Not verified")).toBeInTheDocument();
    expect(second.queryByText("Checksum verified")).not.toBeInTheDocument();

    expect(screen.getByText(/kept for 30 days/)).toBeInTheDocument();
  });

  it("AC-ADM-001.2: confirms the backup, the isolated target, and the second approver, then shows Pending approval", async () => {
    const { user, called } = openPage({
      [LIST]: [listOf(backup, older), listOf({ ...backup, restoreStatus: "pending" }, older)],
      [`POST ${RESTORE}`]: { status: 202, body: receipt("pending") },
      [`GET ${RESTORE}`]: restoreState("pending", { requestedBy: me.id }),
    });

    await user.click(
      await screen.findByRole("button", {
        name: `Request restore of the backup from ${shown(backup.createdAt)}`,
      }),
    );

    const dialog = screen.getByRole("dialog", { name: "Request a restore" });
    expect(dialog).toHaveTextContent(shown(backup.createdAt));
    expect(dialog).toHaveTextContent("the isolated restore database");
    expect(dialog).toHaveTextContent(
      "A second superadministrator must approve this request before the restore starts.",
    );
    expect(called(`POST ${RESTORE}`)).toHaveLength(0);

    await user.click(within(dialog).getByRole("button", { name: "Request restore" }));

    expect(await screen.findByText("Pending approval")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const posts = called(`POST ${RESTORE}`);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.body).toBeUndefined();
    // The state is read back from the restore status GET, not from the 202 body.
    await waitFor(() => expect(called(`GET ${RESTORE}`).length).toBeGreaterThan(0));
    expect(
      await screen.findByText("Waiting for another superadministrator to approve your request."),
    ).toBeInTheDocument();
  });

  it("closes the confirmation from the keyboard without requesting anything", async () => {
    const { user, called } = openPage({
      [`POST ${RESTORE}`]: { status: 202, body: receipt("pending") },
    });

    const request = await screen.findByRole("button", {
      name: `Request restore of the backup from ${shown(backup.createdAt)}`,
    });
    request.focus();
    await user.keyboard("{Enter}");

    const dialog = screen.getByRole("dialog", { name: "Request a restore" });
    // Cancel takes the focus first, so Enter backs out rather than confirming.
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(called(`POST ${RESTORE}`)).toHaveLength(0);
  });

  it("shows a refused request inside the confirmation", async () => {
    const { user } = openPage({
      [`POST ${RESTORE}`]: {
        status: 409,
        body: { code: "RESTORE_ALREADY_REQUESTED", detail: "A restore is already requested." },
      },
    });

    await user.click(
      await screen.findByRole("button", {
        name: `Request restore of the backup from ${shown(backup.createdAt)}`,
      }),
    );
    const dialog = screen.getByRole("dialog", { name: "Request a restore" });
    await user.click(within(dialog).getByRole("button", { name: "Request restore" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "A restore is already requested.",
    );
  });

  it("shows Approve to a superadmin who did not ask for the restore", async () => {
    openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "pending" }),
      [`GET ${RESTORE}`]: restoreState("pending", { requestedBy: OTHER_SUPERADMIN }),
    });

    expect(
      await screen.findByRole("button", {
        name: `Approve restore of the backup from ${shown(backup.createdAt)}`,
      }),
    ).toBeEnabled();
    expect(screen.getByText("Pending approval")).toBeInTheDocument();
  });

  it("hides Approve from the superadmin who asked for the restore", async () => {
    openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "pending" }),
      [`GET ${RESTORE}`]: restoreState("pending", { requestedBy: me.id }),
    });

    expect(
      await screen.findByText("Waiting for another superadministrator to approve your request."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve restore/ })).not.toBeInTheDocument();
  });

  it("approves another superadmin's request and reads the new state back", async () => {
    const { user, called } = openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "pending" }),
      [`GET ${RESTORE}`]: [restoreState("pending"), restoreState("approved")],
      [`POST ${RESTORE}/approve`]: { status: 200, body: receipt("approved") },
    });

    await user.click(await screen.findByRole("button", { name: /Approve restore/ }));

    expect(await screen.findByText("Approved. The restore starts shortly.")).toBeInTheDocument();
    expect(called(`POST ${RESTORE}/approve`)).toHaveLength(1);
    expect(called(`POST ${RESTORE}/approve`)[0]!.body).toBeUndefined();
    expect(screen.queryByRole("button", { name: /Approve restore/ })).not.toBeInTheDocument();
  });

  it.each([
    ["AC-ADM-001.3", 403, "DUAL_AUTH_SAME_ACTOR", SAME_ACTOR],
    ["AC-ADM-001.4", 409, "BACKUP_CHECKSUM_MISMATCH", CHECKSUM],
    ["AC-ADM-001.5", 422, "RESTORE_TARGET_FORBIDDEN", PRODUCTION],
    [
      "storage not configured",
      503,
      "BACKUP_STORAGE_NOT_CONFIGURED",
      "Backup storage is not set up on the server yet, so nothing can be restored. Ask the system administrator to set it up.",
    ],
  ])("%s: an approval refused with %i %s shows its message", async (_, status, code, message) => {
    const { user } = openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "pending" }),
      [`GET ${RESTORE}`]: restoreState("pending"),
      [`POST ${RESTORE}/approve`]: {
        status,
        body: { status, code, detail: "The API's own words.", message: "The API's own words." },
      },
    });

    await user.click(await screen.findByRole("button", { name: /Approve restore/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByText("The API's own words.")).not.toBeInTheDocument();
  });

  it("AC-ADM-001.4: a restore that failed its checksum says nothing was restored", async () => {
    openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "failed" }),
      [`GET ${RESTORE}`]: restoreState("failed", { errorCode: "BACKUP_CHECKSUM_MISMATCH" }),
    });

    expect(await screen.findByText("Restore failed")).toBeInTheDocument();
    expect(await screen.findByText(CHECKSUM)).toBeInTheDocument();
  });

  it("AC-ADM-001.6: shows a running restore's progress and reads it every 10 seconds until it succeeds", async () => {
    // Real time keeps flowing too, so Testing Library's own waiting still works.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { called } = openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "running" }),
      [`GET ${RESTORE}`]: [
        restoreState("running", { percent: 40 }),
        restoreState("running", { percent: 80 }),
        restoreState("succeeded"),
      ],
    });

    expect(await screen.findByText("Restore running")).toBeInTheDocument();
    const progress = screen.getByRole("progressbar", { name: /Restore progress/ });
    expect(progress).toHaveAttribute("value", "40");
    expect(screen.getByText(/40% done/)).toBeInTheDocument();
    expect(called(`GET ${RESTORE}`)).toHaveLength(1);

    await wait(8_000);
    expect(called(`GET ${RESTORE}`)).toHaveLength(1);

    await wait(2_000);
    await waitFor(() => expect(screen.getByText(/80% done/)).toBeInTheDocument());
    expect(called(`GET ${RESTORE}`)).toHaveLength(2);

    await wait(10_000);
    expect(await screen.findByText("Restore succeeded")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(called(`GET ${RESTORE}`)).toHaveLength(3);

    // Succeeded is final: no more reads.
    await wait(30_000);
    expect(called(`GET ${RESTORE}`)).toHaveLength(3);
  });

  it("AC-ADM-001.6: stops reading a running restore once it fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { called } = openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "running" }),
      [`GET ${RESTORE}`]: [
        restoreState("running", { percent: 10 }),
        restoreState("failed", { errorCode: "RESTORE_FAILED" }),
      ],
    });

    expect(await screen.findByText("Restore running")).toBeInTheDocument();
    await wait(10_000);
    expect(await screen.findByText("Restore failed")).toBeInTheDocument();
    expect(screen.getByText("The restore stopped before it finished.")).toBeInTheDocument();

    await wait(30_000);
    expect(called(`GET ${RESTORE}`)).toHaveLength(2);
  });

  it("does not poll a pending request", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { called } = openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "pending" }),
      [`GET ${RESTORE}`]: restoreState("pending"),
    });

    await screen.findByRole("button", { name: /Approve restore/ });
    await wait(30_000);
    expect(called(`GET ${RESTORE}`)).toHaveLength(1);
  });

  it("AC-ADM-001.7: an admin session refused with SUPERADMIN_ROLE_REQUIRED sees no backups", async () => {
    openPage({
      [LIST]: {
        status: 403,
        body: { status: 403, code: "SUPERADMIN_ROLE_REQUIRED", detail: "Superadmin only." },
      },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only superadministrators can manage backups.",
    );
    expect(screen.queryByRole("list", { name: "Backups" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows a loading message while the list loads", async () => {
    openPage({ [LIST]: "pending" });

    expect(await screen.findByRole("status")).toHaveTextContent("Loading backups");
  });

  it("shows a message when there are no backups", async () => {
    openPage({ [LIST]: listOf() });

    expect(await screen.findByText(/No backups yet/)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Backups" })).not.toBeInTheDocument();
  });

  it("shows an error with Retry, and Retry loads the list", async () => {
    const { user, called } = openPage({
      [LIST]: [{ status: 500, body: { status: 500, detail: "Server error." } }, listOf(backup)],
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We could not load the backups.");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    expect(await screen.findByRole("list", { name: "Backups" })).toBeInTheDocument();
    expect(called(LIST)).toHaveLength(2);
  });

  it("lists Backups in the superadmin navigation", async () => {
    const { user, router } = openPage({}, "/dashboard");

    const nav = await screen.findByRole("navigation", { name: "Superadmin" });
    const link = within(nav).getByRole("link", { name: "Backups" });
    expect(link).toHaveAttribute("href", "/backups");

    await user.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe("/backups"));
    expect(await screen.findByRole("heading", { name: "Backups", level: 1 })).toBeInTheDocument();
    // The shell re-renders on the new page, so read the navigation again.
    const navAfter = screen.getByRole("navigation", { name: "Superadmin" });
    expect(within(navAfter).getByRole("link", { name: "Backups" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("sends a signed-out visitor from /backups to sign-in", async () => {
    mockApi({});
    const router = renderApp("/backups");

    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("passes the axe check with the list loaded", async () => {
    openPage({
      [LIST]: listOf({ ...backup, restoreStatus: "running" }, older),
      [`GET ${RESTORE}`]: restoreState("running", { percent: 40 }),
    });
    await screen.findByRole("progressbar");

    const results = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });

  it("passes the axe check with the confirmation open", async () => {
    const { user } = openPage();
    await user.click(
      await screen.findByRole("button", {
        name: `Request restore of the backup from ${shown(backup.createdAt)}`,
      }),
    );
    await screen.findByRole("dialog", { name: "Request a restore" });

    const results = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
