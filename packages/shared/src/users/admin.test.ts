import { afterEach, describe, expect, it, vi } from "vitest";

import { createApiClient } from "../api/client";
import { conflictField, createAdminUsersApi, filterQuery, listRoleOf } from "./admin";

const api = createAdminUsersApi(createApiClient("http://api.test/api/v1"));
const USER = "6f1c1e8e-0000-4000-8000-000000000010";

const row = {
  id: USER,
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
};

function respond(status: number, body?: unknown) {
  const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("admin users API (US-ADM-002)", () => {
  it("AC-ADM-002.3: lists accounts with the role and status filters and paging", async () => {
    const fetchMock = respond(200, { items: [row], total: 1, limit: 25, offset: 0 });

    await expect(
      api.list("token", { role: "STUDENT", isActive: false }, { limit: 25, offset: 50 }),
    ).resolves.toEqual({
      items: [
        {
          id: USER,
          email: row.email,
          name: "Juan Dela Cruz",
          institutionalId: "2026-00001-MN-0",
          role: "STUDENT",
          isActive: true,
        },
      ],
      total: 1,
      limit: 25,
      offset: 0,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "http://api.test/api/v1/admin/users?role=STUDENT&is_active=false&limit=25&offset=50",
    );
    expect(init.method).toBe("GET");
  });

  it("falls back to full_name and keeps a missing role and id as null", async () => {
    respond(200, {
      items: [{ ...row, name: null, institutional_id: null, role: null }],
      total: 1,
      limit: 25,
      offset: 0,
    });

    const page = await api.list("token", {}, { limit: 25, offset: 0 });

    expect(page.items[0]).toMatchObject({
      name: "Juan Dela Cruz",
      institutionalId: null,
      role: null,
    });
  });

  it("refuses a role the list does not know", async () => {
    respond(200, { items: [{ ...row, role: "OWNER" }], total: 1, limit: 25, offset: 0 });
    await expect(api.list("token", {}, { limit: 25, offset: 0 })).rejects.toMatchObject({
      code: "INVALID_RESPONSE",
    });
  });

  it("AC-ADM-002.9: exports the CSV for the same filters, unpaged", async () => {
    const fetchMock = vi
      .fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(
        new Response("name,institutionalId,role,status\r\n", {
          status: 200,
          headers: { "Content-Type": "text/csv" },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const blob = await api.exportCsv("token", { role: "FACULTY", isActive: true });

    expect(await blob.text()).toContain("name,institutionalId,role,status");
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/admin/users/export?role=FACULTY&is_active=true");
  });

  it("AC-ADM-002.1: creates an account with a snake_case body, leaving out blank fields", async () => {
    const fetchMock = respond(201, row);

    await expect(
      api.create("token", {
        firstName: " Juan ",
        surname: "Dela Cruz",
        email: "juan@iskolarngbayan.pup.edu.ph",
        role: "faculty",
        institutionalId: "2026-00001-MN-0",
        department: "Computer Science",
        college: "  ",
      }),
    ).resolves.toEqual({
      id: USER,
      email: row.email,
      fullName: "Juan Dela Cruz",
      isActive: true,
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://api.test/api/v1/admin/users");
    expect(JSON.parse(String(init.body))).toEqual({
      first_name: "Juan",
      surname: "Dela Cruz",
      email: "juan@iskolarngbayan.pup.edu.ph",
      role: "faculty",
      institutional_id: "2026-00001-MN-0",
      department: "Computer Science",
    });
  });

  it("AC-ADM-002.2: names the field a 409 USER_ALREADY_EXISTS is about", async () => {
    respond(409, { code: "USER_ALREADY_EXISTS", detail: "Taken.", field: "institutional_id" });
    const error = await api
      .create("token", { firstName: "A", surname: "B", email: "a@b.ph", role: "admin_finance" })
      .catch((e: unknown) => e);
    expect(conflictField(error)).toBe("institutionalId");
  });

  it("AC-ADM-002.4 to .6: posts deactivate, reactivate, and reissue with no body", async () => {
    const fetchMock = respond(200, { ...row, is_active: false });
    await expect(api.deactivate("token", USER)).resolves.toMatchObject({ isActive: false });
    await api.reactivate("token", USER);
    respond(204);
    await expect(api.reissueTemporaryPassword("token", USER)).resolves.toBeUndefined();

    const urls = fetchMock.mock.calls.map((call) => (call as [string, RequestInit])[0]);
    expect(urls).toEqual([
      `http://api.test/api/v1/admin/users/${USER}/deactivate`,
      `http://api.test/api/v1/admin/users/${USER}/reactivate`,
    ]);
    const reissue = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit];
    expect(reissue[0]).toBe(
      `http://api.test/api/v1/admin/users/${USER}/reissue-temporary-password`,
    );
    expect(reissue[1].body).toBeUndefined();
  });
});

describe("helpers", () => {
  it("writes no query string for no filters", () => {
    expect(filterQuery({})).toBe("");
  });

  it("maps an account role to the list role it shows under", () => {
    expect(listRoleOf("student")).toBe("STUDENT");
    expect(listRoleOf("faculty")).toBe("FACULTY");
    expect(listRoleOf("admin_dean")).toBe("ADMIN");
  });
});
