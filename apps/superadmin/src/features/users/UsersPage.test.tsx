import { mockApi } from "@cbpupsis/account/testing";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { me, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";
import { ALREADY_EXISTS } from "./UsersPage";

const LIST = "GET /admin/users";
const JUAN = "6f1c1e8e-0000-4000-8000-000000000010";
const MARIA = "6f1c1e8e-0000-4000-8000-000000000011";

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: JUAN,
    email: "juan@iskolarngbayan.pup.edu.ph",
    full_name: "Juan Dela Cruz",
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    email_verified_at: "2026-12-01T00:00:00Z",
    name: "Juan Dela Cruz",
    institutional_id: "2026-00001-MN-0",
    role: "STUDENT",
    permissions: [],
    page_permissions: [],
    ...overrides,
  };
}

const juan = row();
const maria = row({
  id: MARIA,
  email: "maria@pup.edu.ph",
  full_name: "Maria Santos",
  name: "Maria Santos",
  institutional_id: "2019-00002-MN-0",
  role: "FACULTY",
  is_active: false,
});
const self = row({
  id: me.id,
  email: me.email,
  full_name: "ICTO Superadmin",
  name: "ICTO Superadmin",
  institutional_id: null,
  role: "SUPERADMIN",
});

function pageOf(items: unknown[], total = items.length, offset = 0) {
  return { status: 200, body: { items, total, limit: 25, offset } };
}

type Routes = Parameters<typeof mockApi>[0];

const dialogMethods = {
  showModal: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal"),
  close: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close"),
};

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openPage(routes: Routes = {}) {
  signInDirectly();
  const http = mockApi({
    "GET /superadmin/me": { status: 200, body: me },
    "POST /auth/superadmin/logout": { status: 204 },
    [LIST]: pageOf([juan, maria, self]),
    ...routes,
  });
  renderApp("/users");
  return { ...http, user: userEvent.setup() };
}

/** The full URLs the page fetched, query strings included. */
function urls(path: string) {
  return vi
    .mocked(fetch)
    .mock.calls.map((call) => new URL(String(call[0])))
    .filter((url) => url.pathname === `/api/v1${path}`)
    .map((url) => url.search);
}

async function rowOf(name: string) {
  const table = await screen.findByRole("table");
  const header = within(table).getByRole("rowheader", { name: new RegExp(name) });
  return within(header.closest("tr")!);
}

describe("Users page (US-ADM-002)", () => {
  it("AC-ADM-002.3: lists name, institutional id, role, and status as text", async () => {
    openPage();

    const juanRow = await rowOf("Juan Dela Cruz");
    expect(juanRow.getByText("2026-00001-MN-0")).toBeInTheDocument();
    expect(juanRow.getByText("Student")).toBeInTheDocument();
    expect(juanRow.getByText("Active")).toBeInTheDocument();

    const mariaRow = await rowOf("Maria Santos");
    expect(mariaRow.getByText("Faculty")).toBeInTheDocument();
    expect(mariaRow.getByText("Inactive")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 to 3 of 3")).toBeInTheDocument();
  });

  it("AC-ADM-002.3: filters by role and status and pages through the list", async () => {
    const { user } = openPage({
      [LIST]: [pageOf([juan], 60), pageOf([maria], 60, 25)],
    });
    await screen.findByRole("table");

    await user.selectOptions(screen.getByRole("combobox", { name: "Role" }), "FACULTY");
    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "false");
    await waitFor(() =>
      expect(urls("/admin/users")).toContain("?role=FACULTY&is_active=false&limit=25&offset=0"),
    );

    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(urls("/admin/users")).toContain("?role=FACULTY&is_active=false&limit=25&offset=25"),
    );
    expect(urls("/admin/users")[0]).toBe("?limit=25&offset=0");
  });

  it("AC-ADM-002.1: creates an account and shows the new row", async () => {
    const created = row({ id: "6f1c1e8e-0000-4000-8000-000000000012", name: "Ana Reyes" });
    const { user, called } = openPage({
      [LIST]: [pageOf([juan]), pageOf([created, juan])],
      "POST /admin/users": { status: 201, body: created },
    });
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: "Create account" }));
    const dialog = screen.getByRole("dialog", { name: "Create account" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: /Role/ }), "faculty");
    await user.type(within(dialog).getByRole("textbox", { name: /First name/ }), "Ana");
    await user.type(within(dialog).getByRole("textbox", { name: /Surname/ }), "Reyes");
    await user.type(within(dialog).getByRole("textbox", { name: /Email/ }), "ana@pup.edu.ph");
    await user.type(
      within(dialog).getByRole("textbox", { name: /Institutional ID/ }),
      "2020-00003-MN-0",
    );
    await user.type(
      within(dialog).getByRole("textbox", { name: /Department/ }),
      "Computer Science",
    );
    await user.click(within(dialog).getByRole("button", { name: "Create account" }));

    expect(await rowOf("Ana Reyes")).toBeTruthy();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByText(/A temporary password was emailed to ana@pup.edu.ph/),
    ).toBeInTheDocument();
    expect(called("POST /admin/users")[0]!.body).toEqual({
      first_name: "Ana",
      surname: "Reyes",
      email: "ana@pup.edu.ph",
      role: "faculty",
      institutional_id: "2020-00003-MN-0",
      department: "Computer Science",
    });
  });

  it("checks the role's required fields before sending anything", async () => {
    const { user, called } = openPage();
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: "Create account" }));
    const dialog = screen.getByRole("dialog", { name: "Create account" });
    await user.click(within(dialog).getByRole("button", { name: "Create account" }));

    expect(within(dialog).getByText("Enter the first name.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter the institutional ID.")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter the program code.")).toBeInTheDocument();
    expect(called("POST /admin/users")).toHaveLength(0);
  });

  it("AC-ADM-002.2: shows the duplicate message next to the field the API names", async () => {
    const { user } = openPage({
      "POST /admin/users": {
        status: 409,
        body: {
          code: "USER_ALREADY_EXISTS",
          detail: "Institutional ID already registered",
          field: "institutional_id",
        },
      },
    });
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: "Create account" }));
    const dialog = screen.getByRole("dialog", { name: "Create account" });
    await user.selectOptions(within(dialog).getByRole("combobox", { name: /Role/ }), "faculty");
    await user.type(within(dialog).getByRole("textbox", { name: /First name/ }), "Ana");
    await user.type(within(dialog).getByRole("textbox", { name: /Surname/ }), "Reyes");
    await user.type(within(dialog).getByRole("textbox", { name: /Email/ }), "ana@pup.edu.ph");
    const id = within(dialog).getByRole("textbox", { name: /Institutional ID/ });
    await user.type(id, "2026-00001-MN-0");
    await user.type(within(dialog).getByRole("textbox", { name: /Department/ }), "CS");
    await user.click(within(dialog).getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(id).toHaveAccessibleDescription(ALREADY_EXISTS));
    expect(id).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("dialog", { name: "Create account" })).toBeInTheDocument();
  });

  it("AC-ADM-002.4: names the account and sends nothing until the deactivation is confirmed", async () => {
    const route = `POST /admin/users/${JUAN}/deactivate`;
    const { user, called } = openPage({
      [LIST]: [pageOf([juan, maria, self]), pageOf([{ ...juan, is_active: false }, maria, self])],
      [route]: { status: 200, body: { ...juan, is_active: false } },
    });

    await user.click(await screen.findByRole("button", { name: "Deactivate Juan Dela Cruz" }));
    const dialog = screen.getByRole("dialog", { name: "Deactivate account" });
    expect(dialog).toHaveTextContent("Juan Dela Cruz");
    expect(dialog).toHaveTextContent("every session they have open ends now");
    expect(called(route)).toHaveLength(0);

    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    expect(await screen.findByText("Juan Dela Cruz was deactivated.")).toBeInTheDocument();
    expect(called(route)).toHaveLength(1);
    expect((await rowOf("Juan Dela Cruz")).getByText("Inactive")).toBeInTheDocument();
  });

  it("closes a confirmation with Cancel and sends nothing", async () => {
    const { user } = openPage();

    await user.click(await screen.findByRole("button", { name: "Deactivate Juan Dela Cruz" }));
    const dialog = screen.getByRole("dialog", { name: "Deactivate account" });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(urls(`/admin/users/${JUAN}/deactivate`)).toHaveLength(0);
  });

  it("AC-ADM-002.5: reactivates an inactive account after confirming", async () => {
    const route = `POST /admin/users/${MARIA}/reactivate`;
    const { user, called } = openPage({
      [route]: { status: 200, body: { ...maria, is_active: true } },
    });

    await user.click(await screen.findByRole("button", { name: "Reactivate Maria Santos" }));
    const dialog = screen.getByRole("dialog", { name: "Reactivate account" });
    expect(dialog).toHaveTextContent("Maria Santos");
    expect(dialog).toHaveTextContent("They will be able to sign in again.");
    await user.click(within(dialog).getByRole("button", { name: "Reactivate" }));

    expect(await screen.findByText("Maria Santos was reactivated.")).toBeInTheDocument();
    expect(called(route)).toHaveLength(1);
  });

  it("AC-ADM-002.6: reissues a temporary password after confirming", async () => {
    const route = `POST /admin/users/${JUAN}/reissue-temporary-password`;
    const { user, called } = openPage({ [route]: { status: 204 } });

    await user.click(
      await screen.findByRole("button", { name: "Reissue temporary password for Juan Dela Cruz" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Reissue temporary password" });
    expect(dialog).toHaveTextContent("A new temporary password is emailed to juan@iskolarngbayan");
    expect(called(route)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Reissue password" }));

    expect(
      await screen.findByText(
        "A new temporary password was emailed to juan@iskolarngbayan.pup.edu.ph.",
      ),
    ).toBeInTheDocument();
    expect(called(route)).toHaveLength(1);
  });

  it("AC-ADM-002.7: disables Deactivate on the signed-in account's own row", async () => {
    openPage();

    const own = await rowOf("ICTO Superadmin");
    await waitFor(() =>
      expect(
        own.getByRole("button", { name: "Deactivate your own account (not allowed)" }),
      ).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Deactivate Juan Dela Cruz" })).toBeEnabled();
  });

  it("AC-ADM-002.9: exports the CSV for the current filters", async () => {
    const createObjectURL = vi.fn(() => "blob:users");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { user } = openPage({
      "GET /admin/users/export": { status: 200, body: "name,institutionalId,role,status" },
    });
    await screen.findByRole("table");

    await user.selectOptions(screen.getByRole("combobox", { name: "Role" }), "STUDENT");
    await user.click(screen.getByRole("button", { name: "Export CSV" }));

    expect(
      await screen.findByText("The CSV of the filtered accounts was downloaded."),
    ).toBeInTheDocument();
    expect(urls("/admin/users/export")).toEqual(["?role=STUDENT"]);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("says so when no account matches", async () => {
    openPage({ [LIST]: pageOf([]) });
    expect(await screen.findByText("No accounts match these filters.")).toBeInTheDocument();
  });

  it("shows a loading message while the list loads", async () => {
    openPage({ [LIST]: "pending" });
    expect(await screen.findByText("Loading accounts…")).toBeInTheDocument();
  });

  it("shows an error with a Retry that loads again", async () => {
    const { user } = openPage({
      [LIST]: [{ status: 500, body: { detail: "Server error." } }, pageOf([juan])],
    });

    expect(await screen.findByText("We could not load the accounts.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await rowOf("Juan Dela Cruz")).toBeTruthy();
  });

  it("refuses a session that is not a superadministrator's, with no retry", async () => {
    openPage({
      [LIST]: { status: 403, body: { code: "SUPERADMIN_ROLE_REQUIRED", detail: "No." } },
    });
    expect(
      await screen.findByText("Only superadministrators can manage accounts."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("passes axe with the list and with the create dialog open", async () => {
    const { user } = openPage();
    await screen.findByRole("table");
    expect((await axe.run(document.body)).violations).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect((await axe.run(document.body)).violations).toEqual([]);
  });
});
