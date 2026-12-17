import { mockApi } from "@cbpupsis/account/testing";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../lib/auth";
import { me, signInDirectly } from "../test/fixtures";
import { renderApp } from "../test/renderApp";
import { createAppRouter } from "./router";

// Backups live only in the superadmin portal (US-ADM-001). The admin app serves Chair, Dean,
// Registrar, and Finance, none of whom may list, request, or approve a restore.

const NAV_SECTIONS = [
  "Users",
  "Academics",
  "Reports",
  "Grade corrections",
  "Financial",
  "Settings",
];

afterEach(async () => {
  await session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openAs(position: string, path: string) {
  signInDirectly();
  mockApi({
    "GET /admin/me": { status: 200, body: { ...me, position } },
    "GET /users/me": { status: 200, body: { full_name: "Admin User", email: me.email } },
    "POST /auth/admin/logout": { status: 204 },
  });
  return { router: renderApp(path), user: userEvent.setup() };
}

describe("No backups in the admin app (US-ADM-001)", () => {
  it("AC-ADM-001.7: the admin router has no /backups route", () => {
    const router = createAppRouter();
    const paths = Object.keys(router.routesByPath);

    expect(paths).not.toContain("/backups");
    expect(paths.some((path) => /backup|restore/i.test(path))).toBe(false);
  });

  it("AC-ADM-001.7: opening /backups in the admin app shows Page not found", async () => {
    openAs("registrar", "/backups");

    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /backups/i })).not.toBeInTheDocument();
  });

  it.each([
    ["Registrar", "registrar"],
    ["Dean", "dean"],
    ["Chair", "chairperson"],
    ["Finance", "finance"],
  ])("AC-ADM-001.7: the %s navigation has no Backups item", async (_, position) => {
    const { user } = openAs(position, "/dashboard");
    await screen.findByRole("heading", { name: "CBPUPSIS Overview", level: 1 });

    expect(screen.queryByRole("button", { name: /backup/i })).not.toBeInTheDocument();
    // The sidebar shows one section's items at a time: open each in turn.
    for (const section of NAV_SECTIONS) {
      const toggle = screen.queryByRole("button", { name: section });
      if (!toggle) continue;
      if (toggle.getAttribute("aria-expanded") !== "true") await user.click(toggle);
      expect(screen.queryByRole("link", { name: /backup/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/backups?/i)).not.toBeInTheDocument();
    }
  });
});
