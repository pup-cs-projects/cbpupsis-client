import { ApiError, errorMessage } from "@cbpupsis/shared/api";
import {
  ACCOUNT_ROLES,
  conflictField,
  INSTITUTIONAL_ID_PATTERN,
  listRoleOf,
  ROLE_REQUIRED_FIELDS,
  USER_ERROR,
  USER_LIST_ROLES,
  type AccountCreateInput,
  type AccountRole,
  type AccountRoleField,
  type UserFilters,
  type UserListItem,
  type UserListRole,
} from "@cbpupsis/shared/users";
import { ModalDialog } from "@cbpupsis/ui";
import { useId, useState, type FormEvent } from "react";

import { SuperadminShell } from "../../app/SuperadminShell";
import { useMe } from "../sign-in/queries";
import { usersDataSource, type UsersDataSource } from "./dataSource";
import {
  PAGE_SIZE,
  useCreateUser,
  useExportUsers,
  useUserAction,
  useUsers,
  type UserAction,
} from "./queries";

const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-brand-border/40 bg-white px-4 py-2 text-sm font-semibold hover:bg-brand-paper disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  button + " border-brand-maroon! bg-brand-maroon! text-white hover:bg-brand-maroon-dark!";
const card = "border-brand-border/25 min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-6";
const alertText = "text-brand-maroon text-sm font-semibold";
const field =
  "border-brand-input-border min-h-11 w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm text-brand-input-text";
const labelText = "block min-w-0 text-sm font-medium text-brand-ink";

/** AC-ADM-002.2: the same sentence whichever field the API names. */
export const ALREADY_EXISTS = "An account with this ID already exists.";

const ROLE_LABELS: Record<UserListRole, string> = {
  STUDENT: "Student",
  FACULTY: "Faculty",
  ADMIN: "Admin",
  SUPERADMIN: "Superadmin",
};

const ACCOUNT_ROLE_LABELS: Record<AccountRole, string> = {
  student: "Student",
  faculty: "Faculty",
  admin_registrar: "Admin: Registrar",
  admin_finance: "Admin: Finance",
  admin_chairperson: "Admin: Chairperson",
  admin_dean: "Admin: Dean",
  admin_advisor: "Admin: Advisor",
};

const FIELD_LABELS: Record<AccountRoleField, string> = {
  institutionalId: "Institutional ID",
  birthdate: "Birthdate",
  program: "Program code",
  yearLevel: "Year level",
  department: "Department",
  college: "College",
};

const nameOf = (user: UserListItem) => user.name ?? user.email;

/** Text for the status; an icon goes with it, so color is never the only signal. */
function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <svg
        aria-hidden
        focusable={false}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={"size-4 shrink-0 " + (active ? "text-brand-success" : "text-brand-muted")}
      >
        {active ? (
          <path d="M20 6 9 17l-5-5" />
        ) : (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m5.6 5.6 12.8 12.8" />
          </>
        )}
      </svg>
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function forbidden(error: unknown) {
  return error instanceof ApiError && error.status === 403;
}

/** Superadmin: list, filter, and export accounts; create, deactivate, reactivate, reissue. */
export function UsersPage({ dataSource = usersDataSource }: { dataSource?: UsersDataSource }) {
  const ids = useId();
  const me = useMe();
  const [filters, setFilters] = useState<UserFilters>({});
  const [offset, setOffset] = useState(0);
  const users = useUsers(dataSource, filters, offset);
  const exporter = useExportUsers(dataSource);
  const [confirming, setConfirming] = useState<{ action: UserAction; user: UserListItem } | null>(
    null,
  );
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const changeFilters = (next: UserFilters) => {
    setFilters(next);
    setOffset(0);
  };

  const exportCsv = () => {
    setNotice(null);
    exporter.mutate(filters, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "users.csv";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
        setNotice("The CSV of the filtered accounts was downloaded.");
      },
    });
  };

  const page = users.data;
  const total = page?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <SuperadminShell>
      <div className="mx-auto max-w-[1200px] space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1>Users</h1>
            <p className="text-brand-muted max-w-2xl text-sm leading-relaxed">
              Create accounts, end or restore access, and send new temporary passwords.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={button}
              disabled={exporter.isPending}
              onClick={exportCsv}
            >
              {exporter.isPending ? "Exporting…" : "Export CSV"}
            </button>
            <button
              type="button"
              className={primary}
              onClick={() => {
                setNotice(null);
                setCreating(true);
              }}
            >
              Create account
            </button>
          </div>
        </header>

        {exporter.isError && (
          <div role="alert" className={card}>
            <p className={alertText}>We could not export the accounts.</p>
            <p className="mt-2 text-sm">{errorMessage(exporter.error)}</p>
            <button type="button" className={button + " mt-4"} onClick={exportCsv}>
              Retry export
            </button>
          </div>
        )}

        <p role="status" className={notice ? card : "sr-only"}>
          {notice}
        </p>

        <section aria-labelledby={`${ids}-filters`} className={card}>
          <h2 id={`${ids}-filters`} className="text-base! font-bold">
            Filters
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:max-w-xl">
            <label className={labelText}>
              Role
              <select
                className={field + " mt-2"}
                value={filters.role ?? ""}
                onChange={(event) =>
                  changeFilters({
                    ...filters,
                    role: (event.target.value || undefined) as UserListRole | undefined,
                  })
                }
              >
                <option value="">All roles</option>
                {USER_LIST_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelText}>
              Status
              <select
                className={field + " mt-2"}
                value={filters.isActive === undefined ? "" : String(filters.isActive)}
                onChange={(event) =>
                  changeFilters({
                    ...filters,
                    isActive: event.target.value === "" ? undefined : event.target.value === "true",
                  })
                }
              >
                <option value="">All statuses</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </label>
          </div>
        </section>

        {users.isPending && (
          <p role="status" className={card}>
            Loading accounts…
          </p>
        )}

        {users.isError && (
          <div role="alert" className={card}>
            <p className={alertText}>
              {forbidden(users.error)
                ? "Only superadministrators can manage accounts."
                : "We could not load the accounts."}
            </p>
            {!forbidden(users.error) && (
              <>
                <p className="mt-2 text-sm">{errorMessage(users.error)}</p>
                <button
                  type="button"
                  className={button + " mt-4"}
                  onClick={() => void users.refetch()}
                >
                  Retry
                </button>
              </>
            )}
          </div>
        )}

        {users.isSuccess && page && page.items.length === 0 && (
          <p className={card}>No accounts match these filters.</p>
        )}

        {users.isSuccess && page && page.items.length > 0 && (
          <section className={card} aria-labelledby={`${ids}-accounts`}>
            <h2 id={`${ids}-accounts`} className="text-base! font-bold">
              Accounts
            </h2>
            <div
              className="focus-visible:outline-brand-maroon mt-3 overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
              role="region"
              aria-label="Accounts table"
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrollable table needs keyboard access at 320px.
              tabIndex={0}
            >
              <table className="w-full text-left text-sm">
                <caption className="sr-only">User accounts</caption>
                <thead className="bg-brand-maroon text-white">
                  <tr>
                    {["Name", "Institutional ID", "Role", "Status", "Actions"].map((text) => (
                      <th scope="col" className="px-4 py-3 whitespace-nowrap" key={text}>
                        {text}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.items.map((user) => {
                    const own = me.data?.id === user.id;
                    const name = nameOf(user);
                    return (
                      <tr key={user.id} className="border-brand-border/25 border-b">
                        <th scope="row" className="px-4 py-4 align-top font-medium">
                          <p>{name}</p>
                          <p className="text-brand-muted mt-1 text-xs font-normal break-all">
                            {user.email}
                          </p>
                        </th>
                        <td className="px-4 py-4 align-top whitespace-nowrap">
                          {user.institutionalId ?? <span className="text-brand-muted">None</span>}
                        </td>
                        <td className="px-4 py-4 align-top">
                          {user.role ? (
                            ROLE_LABELS[user.role]
                          ) : (
                            <span className="text-brand-muted">No role</span>
                          )}
                        </td>
                        <td className="px-4 py-4 align-top">
                          <StatusBadge active={user.isActive} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap gap-2">
                            {user.isActive ? (
                              <button
                                type="button"
                                className={button}
                                disabled={own}
                                aria-label={
                                  own
                                    ? "Deactivate your own account (not allowed)"
                                    : `Deactivate ${name}`
                                }
                                title={own ? "You cannot deactivate your own account." : undefined}
                                onClick={() => {
                                  setNotice(null);
                                  setConfirming({ action: "deactivate", user });
                                }}
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={button}
                                aria-label={`Reactivate ${name}`}
                                onClick={() => {
                                  setNotice(null);
                                  setConfirming({ action: "reactivate", user });
                                }}
                              >
                                Reactivate
                              </button>
                            )}
                            {user.isActive && (
                              <button
                                type="button"
                                className={button}
                                aria-label={`Reissue temporary password for ${name}`}
                                onClick={() => {
                                  setNotice(null);
                                  setConfirming({ action: "reissue", user });
                                }}
                              >
                                Reissue password
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <nav
              aria-label="Accounts pages"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
            >
              <p>
                Showing {from} to {to} of {total}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={button}
                  disabled={offset === 0 || users.isFetching}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Previous page
                </button>
                <button
                  type="button"
                  className={button}
                  disabled={offset + PAGE_SIZE >= total || users.isFetching}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next page
                </button>
              </div>
            </nav>
          </section>
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          action={confirming.action}
          user={confirming.user}
          dataSource={dataSource}
          onClose={() => setConfirming(null)}
          onDone={(message) => {
            setConfirming(null);
            setNotice(message);
          }}
        />
      )}

      {creating && (
        <CreateDialog
          dataSource={dataSource}
          onClose={() => setCreating(false)}
          onCreated={(input) => {
            setCreating(false);
            // Show the new row: back to the first page, and drop a filter that would hide it.
            const role = listRoleOf(input.role);
            if ((filters.role && filters.role !== role) || filters.isActive === false) {
              setFilters({});
            }
            setOffset(0);
            setNotice(
              `Account created for ${input.firstName} ${input.surname}. A temporary password was emailed to ${input.email}.`,
            );
          }}
        />
      )}
    </SuperadminShell>
  );
}

const ACTION_COPY: Record<
  UserAction,
  {
    title: string;
    confirm: string;
    busy: string;
    body: (user: UserListItem) => string;
    done: (user: UserListItem) => string;
  }
> = {
  deactivate: {
    title: "Deactivate account",
    confirm: "Deactivate",
    busy: "Deactivating…",
    body: () =>
      "They will not be able to sign in, and every session they have open ends now. You can reactivate the account later.",
    done: (user) => `${nameOf(user)} was deactivated.`,
  },
  reactivate: {
    title: "Reactivate account",
    confirm: "Reactivate",
    busy: "Reactivating…",
    body: () => "They will be able to sign in again.",
    done: (user) => `${nameOf(user)} was reactivated.`,
  },
  reissue: {
    title: "Reissue temporary password",
    confirm: "Reissue password",
    busy: "Reissuing…",
    body: (user) =>
      `A new temporary password is emailed to ${user.email}. Every session they have open ends now, and they must change the password at their next sign-in.`,
    done: (user) => `A new temporary password was emailed to ${user.email}.`,
  },
};

function ConfirmDialog({
  action,
  user,
  dataSource,
  onClose,
  onDone,
}: {
  action: UserAction;
  user: UserListItem;
  dataSource: UsersDataSource;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const mutation = useUserAction(dataSource);
  const copy = ACTION_COPY[action];

  return (
    <ModalDialog open title={copy.title} busy={mutation.isPending} onClose={onClose}>
      <div className="mt-4 space-y-3 text-sm">
        <p>
          Account: <strong>{nameOf(user)}</strong>
          {user.institutionalId ? ` (${user.institutionalId})` : ""}, {user.email}
        </p>
        <p>{copy.body(user)}</p>
        {mutation.isError && (
          <p role="alert" className={alertText}>
            {errorMessage(mutation.error)}
          </p>
        )}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          data-initial-focus
          className={button}
          disabled={mutation.isPending}
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          className={primary}
          disabled={mutation.isPending}
          onClick={() =>
            mutation.mutate(
              { action, userId: user.id },
              { onSuccess: () => onDone(copy.done(user)) },
            )
          }
        >
          {mutation.isPending ? copy.busy : copy.confirm}
        </button>
      </div>
    </ModalDialog>
  );
}

type FormFields = {
  firstName: string;
  surname: string;
  email: string;
  institutionalId: string;
  birthdate: string;
  program: string;
  yearLevel: string;
  department: string;
  college: string;
};
type FormField = keyof FormFields;

const EMPTY: FormFields = {
  firstName: "",
  surname: "",
  email: "",
  institutionalId: "",
  birthdate: "",
  program: "",
  yearLevel: "",
  department: "",
  college: "",
};

function validate(values: FormFields, role: AccountRole): Partial<Record<FormField, string>> {
  const errors: Partial<Record<FormField, string>> = {};
  const required = new Set<AccountRoleField>(ROLE_REQUIRED_FIELDS[role]);
  if (!values.firstName.trim()) errors.firstName = "Enter the first name.";
  if (!values.surname.trim()) errors.surname = "Enter the surname.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
    errors.email = "Enter an email address, such as name@pup.edu.ph.";
  const id = values.institutionalId.trim();
  if (required.has("institutionalId") && !id)
    errors.institutionalId = "Enter the institutional ID.";
  else if (id && !INSTITUTIONAL_ID_PATTERN.test(id))
    errors.institutionalId = "Use the format YYYY-NNNNN-XX-N, such as 2026-00001-MN-0.";
  if (required.has("birthdate")) {
    if (!values.birthdate) errors.birthdate = "Enter the birthdate.";
    else if (values.birthdate >= new Date().toISOString().slice(0, 10))
      errors.birthdate = "The birthdate must be in the past.";
  }
  if (required.has("program") && !values.program.trim()) errors.program = "Enter the program code.";
  if (required.has("yearLevel") && !/^[1-6]$/.test(values.yearLevel))
    errors.yearLevel = "Choose a year level from 1 to 6.";
  if (required.has("department") && !values.department.trim())
    errors.department = "Enter the department.";
  if (required.has("college") && !values.college.trim()) errors.college = "Enter the college.";
  return errors;
}

function CreateDialog({
  dataSource,
  onClose,
  onCreated,
}: {
  dataSource: UsersDataSource;
  onClose: () => void;
  onCreated: (input: AccountCreateInput) => void;
}) {
  const ids = useId();
  const create = useCreateUser(dataSource);
  const [role, setRole] = useState<AccountRole>("student");
  const [values, setValues] = useState<FormFields>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<FormField, string>>>({});
  const required = new Set<AccountRoleField>(ROLE_REQUIRED_FIELDS[role]);
  const conflict = conflictField(create.error);
  const conflictKnown = conflict !== null;
  const shownErrors: Partial<Record<FormField, string>> = {
    ...errors,
    ...(conflict ? { [conflict]: ALREADY_EXISTS } : {}),
  };

  const set = (name: FormField, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    if (create.isError) create.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values, role);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`${ids}-${first}`)?.focus();
      return;
    }
    const optional = (name: AccountRoleField) =>
      required.has(name) || (name === "institutionalId" && values.institutionalId.trim())
        ? values[name].trim()
        : undefined;
    const input: AccountCreateInput = {
      firstName: values.firstName.trim(),
      surname: values.surname.trim(),
      email: values.email.trim(),
      role,
      institutionalId: optional("institutionalId"),
      birthdate: optional("birthdate"),
      program: optional("program"),
      yearLevel: required.has("yearLevel") ? Number(values.yearLevel) : undefined,
      department: optional("department"),
      college: optional("college"),
    };
    create.mutate(input, { onSuccess: () => onCreated(input) });
  };

  const input = (name: FormField, label: string, mandatory: boolean, type = "text") => (
    <div className="min-w-0">
      <label htmlFor={`${ids}-${name}`} className={labelText}>
        {label}
        {mandatory ? (
          <span className="text-brand-maroon"> (required)</span>
        ) : (
          <span className="text-brand-muted"> (optional)</span>
        )}
      </label>
      <input
        id={`${ids}-${name}`}
        type={type}
        className={field + " mt-2"}
        value={values[name]}
        onChange={(event) => set(name, event.target.value)}
        aria-invalid={Boolean(shownErrors[name])}
        aria-describedby={`${ids}-${name}-error`}
        autoComplete="off"
      />
      <p id={`${ids}-${name}-error`} className={alertText + " mt-1 min-h-5"}>
        {shownErrors[name]}
      </p>
    </div>
  );

  return (
    <ModalDialog open title="Create account" busy={create.isPending} onClose={onClose}>
      <form noValidate onSubmit={submit} className="mt-4 space-y-2">
        <p className="text-brand-muted text-sm">
          The account is emailed a temporary password, which it must change at first sign-in.
        </p>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {input("firstName", "First name", true)}
          {input("surname", "Surname", true)}
        </div>
        {input("email", "Email", true, "email")}
        <div className="min-w-0 pb-6">
          <label htmlFor={`${ids}-role`} className={labelText}>
            Role<span className="text-brand-maroon"> (required)</span>
          </label>
          <select
            id={`${ids}-role`}
            data-initial-focus
            className={field + " mt-2"}
            value={role}
            onChange={(event) => {
              setRole(event.target.value as AccountRole);
              setErrors({});
            }}
          >
            {ACCOUNT_ROLES.map((value) => (
              <option key={value} value={value}>
                {ACCOUNT_ROLE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {input("institutionalId", FIELD_LABELS.institutionalId, required.has("institutionalId"))}
        {required.has("birthdate") && input("birthdate", FIELD_LABELS.birthdate, true, "date")}
        {required.has("program") && input("program", FIELD_LABELS.program, true)}
        {required.has("yearLevel") && (
          <div className="min-w-0">
            <label htmlFor={`${ids}-yearLevel`} className={labelText}>
              Year level<span className="text-brand-maroon"> (required)</span>
            </label>
            <select
              id={`${ids}-yearLevel`}
              className={field + " mt-2"}
              value={values.yearLevel}
              onChange={(event) => set("yearLevel", event.target.value)}
              aria-invalid={Boolean(shownErrors.yearLevel)}
              aria-describedby={`${ids}-yearLevel-error`}
            >
              <option value="">Choose a year level</option>
              {[1, 2, 3, 4, 5, 6].map((level) => (
                <option key={level} value={String(level)}>
                  Year {level}
                </option>
              ))}
            </select>
            <p id={`${ids}-yearLevel-error`} className={alertText + " mt-1 min-h-5"}>
              {shownErrors.yearLevel}
            </p>
          </div>
        )}
        {required.has("department") && input("department", FIELD_LABELS.department, true)}
        {required.has("college") && input("college", FIELD_LABELS.college, true)}

        {create.isError && !conflictKnown && (
          <p role="alert" className={alertText}>
            {create.error instanceof ApiError && create.error.code === USER_ERROR.alreadyExists
              ? ALREADY_EXISTS
              : create.error instanceof ApiError && create.error.code === USER_ERROR.programUnknown
                ? "No active program has that code. Check the program code."
                : create.error instanceof ApiError &&
                    create.error.status === 422 &&
                    !create.error.detail
                  ? "Check the fields, then create the account again."
                  : errorMessage(create.error)}
          </p>
        )}
        {conflictKnown && (
          <p role="alert" className="sr-only">
            {ALREADY_EXISTS}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-3 pt-4">
          <button type="button" className={button} disabled={create.isPending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={primary} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create account"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
