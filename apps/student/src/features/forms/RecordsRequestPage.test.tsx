import { mockApi } from "@cbpupsis/account/testing";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";

const LIST_ROUTE = "GET /student/records-requests";
const FILE_ROUTE = "POST /student/records-requests";
const REQUEST_ID = "70000000-0000-4000-8000-000000000001";
const DOCUMENT_ROUTE = `GET /student/records-requests/${REQUEST_ID}/document`;

type Body = Record<string, unknown>;

/** One request as the API sends it (RecordsRequestRead, camelCase). */
function request(overrides: Body = {}): Body {
  return {
    requestId: REQUEST_ID,
    studentId: me.id,
    type: "TRANSCRIPT",
    purpose: "Graduate school application",
    state: "PENDING_CLEARANCE",
    remarks: null,
    verificationCode: null,
    issuedAt: null,
    decidedAt: null,
    createdAt: "2026-12-01T02:00:00Z",
    ...overrides,
  };
}

const issued = () =>
  request({
    state: "ISSUED",
    verificationCode: "vc-8f2k1",
    issuedAt: "2026-12-03T02:00:00Z",
    decidedAt: "2026-12-03T02:00:00Z",
  });

const dialogMethods = {
  showModal: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal"),
  close: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close"),
};

beforeEach(() => {
  // jsdom has no modal dialogs; the confirmation only needs to open and close.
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

afterEach(() => {
  // Unmount first: an open dialog closes itself on unmount.
  cleanup();
  for (const name of ["showModal", "close"] as const) {
    if (dialogMethods[name])
      Object.defineProperty(HTMLDialogElement.prototype, name, dialogMethods[name]!);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
  session.signOut();
  vi.unstubAllGlobals();
});

function openPage(routes: Parameters<typeof mockApi>[0] = {}) {
  signInDirectly();
  const api = mockApi({
    [ME_ROUTE]: { status: 200, body: me },
    [LIST_ROUTE]: { status: 200, body: [] },
    ...routes,
  });
  renderApp("/forms/records");
  return { api, user: userEvent.setup() };
}

const form = () => screen.findByRole("form", { name: "Request a record" });

async function fill(user: ReturnType<typeof userEvent.setup>, document: string, purpose: string) {
  const recordsForm = await form();
  await user.click(within(recordsForm).getByRole("radio", { name: new RegExp(document) }));
  await user.type(within(recordsForm).getByLabelText("Purpose (required)"), purpose);
  await user.click(within(recordsForm).getByRole("button", { name: "Send request" }));
  return recordsForm;
}

describe("RecordsRequestPage form (US-FORM-005)", () => {
  it("AC-FORM-005.1: shows a document type picker and a purpose field", async () => {
    openPage();
    const recordsForm = await form();
    const group = within(recordsForm).getByRole("group", { name: "Document (required)" });
    expect(
      within(group).getByRole("radio", { name: /Official transcript of records/ }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole("radio", { name: /Certificate of Honorable Dismissal/ }),
    ).toBeInTheDocument();
    expect(within(recordsForm).getByLabelText("Purpose (required)")).toBeInTheDocument();
  });

  it("AC-FORM-005.1: files a transcript request and confirms it as Pending clearance", async () => {
    const { api, user } = openPage({
      [LIST_ROUTE]: [
        { status: 200, body: [] },
        { status: 200, body: [request()] },
      ],
      [FILE_ROUTE]: { status: 201, body: request() },
    });
    await fill(user, "Official transcript", "Graduate school application");
    expect(
      await screen.findByText(/Request sent\. State: Pending clearance\./),
    ).toBeInTheDocument();
    expect(api.called(FILE_ROUTE)[0]!.body).toEqual({
      type: "TRANSCRIPT",
      purpose: "Graduate school application",
    });
    // No confirmation for a transcript.
    expect(screen.queryByRole("dialog")).toBeNull();
    const list = screen.getByRole("region", { name: "My requests" });
    expect(await within(list).findByText("Official transcript of records")).toBeInTheDocument();
  });

  it("asks for both fields and sends nothing when they are empty", async () => {
    const { api, user } = openPage();
    const recordsForm = await form();
    await user.click(within(recordsForm).getByRole("button", { name: "Send request" }));
    expect(await within(recordsForm).findByText("Choose the document you need.")).toBeVisible();
    expect(within(recordsForm).getByText("Say what the document is for.")).toBeInTheDocument();
    expect(api.called(FILE_ROUTE)).toHaveLength(0);
  });

  it("AC-FORM-005.4: an honorable dismissal asks to confirm that it ends enrollment at PUP", async () => {
    const { api, user } = openPage({
      [FILE_ROUTE]: { status: 201, body: request({ type: "HONORABLE_DISMISSAL" }) },
    });
    await fill(user, "Honorable Dismissal", "Transferring to another university");
    const dialog = await screen.findByRole("dialog", { name: "Request honorable dismissal?" });
    expect(dialog).toHaveTextContent("ends your enrollment at PUP");
    expect(api.called(FILE_ROUTE)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Yes, request it" }));
    expect(
      await screen.findByText(/Request sent\. State: Pending clearance\./),
    ).toBeInTheDocument();
    expect(api.called(FILE_ROUTE)[0]!.body).toEqual({
      type: "HONORABLE_DISMISSAL",
      purpose: "Transferring to another university",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("AC-FORM-005.4: cancelling the confirmation sends nothing", async () => {
    const { api, user } = openPage();
    await fill(user, "Honorable Dismissal", "Transfer");
    const dialog = await screen.findByRole("dialog", { name: "Request honorable dismissal?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.called(FILE_ROUTE)).toHaveLength(0);
  });

  it("shows the API's message when filing fails", async () => {
    const { user } = openPage({
      [FILE_ROUTE]: {
        status: 500,
        body: { status: 500, message: "Error", detail: "Try again later." },
      },
    });
    const recordsForm = await fill(user, "Official transcript", "Work");
    expect(await within(recordsForm).findByRole("alert")).toHaveTextContent(
      "We couldn't send your request.",
    );
  });
});

describe("RecordsRequestPage list (US-FORM-005)", () => {
  it("lists each request with its state as an icon and text", async () => {
    openPage({
      [LIST_ROUTE]: {
        status: 200,
        body: [request(), request({ requestId: "r-2", type: "HONORABLE_DISMISSAL" })],
      },
    });
    const list = await screen.findByRole("region", { name: "My requests" });
    const states = await within(list).findAllByText("Pending clearance");
    expect(states).toHaveLength(2);
    expect(states[0]!.parentElement!.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(within(list).getByText("Certificate of Honorable Dismissal")).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /Download/ })).toBeNull();
  });

  it("AC-FORM-005.3: an issued request has a Download button that saves the PDF", async () => {
    const createObjectURL = vi.fn(() => "blob:record");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const { api, user } = openPage({
      [LIST_ROUTE]: { status: 200, body: [issued()] },
      [DOCUMENT_ROUTE]: {
        status: 200,
        body: "%PDF-1.4",
        headers: { "Content-Type": "application/pdf" },
      },
    });
    const list = await screen.findByRole("region", { name: "My requests" });
    expect(await within(list).findByText("vc-8f2k1")).toBeInTheDocument();
    await user.click(
      within(list).getByRole("button", {
        name: /^Download Official transcript of records, filed /,
      }),
    );
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(api.called(DOCUMENT_ROUTE)).toHaveLength(1);
  });

  it("AC-FORM-005.3: a failed download says so", async () => {
    const { user } = openPage({
      [LIST_ROUTE]: { status: 200, body: [issued()] },
      [DOCUMENT_ROUTE]: {
        status: 409,
        body: { status: 409, message: "Conflict", code: "RECORDS_DOCUMENT_NOT_ISSUED" },
      },
    });
    const list = await screen.findByRole("region", { name: "My requests" });
    await user.click(await within(list).findByRole("button", { name: /^Download/ }));
    expect(await within(list).findByRole("alert")).toHaveTextContent(
      "This document is not issued yet.",
    );
  });

  it("AC-FORM-005.5: a rejected request shows the Registrar's remarks", async () => {
    openPage({
      [LIST_ROUTE]: {
        status: 200,
        body: [request({ state: "REJECTED", remarks: "Purpose is unclear." })],
      },
    });
    const list = await screen.findByRole("region", { name: "My requests" });
    expect(await within(list).findByText("Rejected")).toBeInTheDocument();
    expect(within(list).getByText("Purpose is unclear.")).toBeInTheDocument();
  });

  it("shows a loading message", async () => {
    openPage({ [LIST_ROUTE]: "pending" });
    expect(await screen.findByText("Loading your requests")).toBeInTheDocument();
  });

  it("says when there are no requests", async () => {
    openPage();
    expect(await screen.findByText("You have not requested any records.")).toBeInTheDocument();
  });

  it("offers Retry on an error, and recovers", async () => {
    const { user } = openPage({
      [LIST_ROUTE]: [
        { status: 500, body: { status: 500, message: "Error", detail: "Boom" } },
        { status: 200, body: [request()] },
      ],
    });
    expect(await screen.findByText("We couldn't load your requests.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    const list = screen.getByRole("region", { name: "My requests" });
    expect(await within(list).findByText("Official transcript of records")).toBeInTheDocument();
  });
});

describe("RecordsRequestPage accessibility", () => {
  it("can be filed with the keyboard alone", async () => {
    const { api, user } = openPage({ [FILE_ROUTE]: { status: 201, body: request() } });
    const recordsForm = await form();
    within(recordsForm)
      .getByRole("radio", { name: /Official transcript/ })
      .focus();
    await user.keyboard(" ");
    await user.tab();
    await user.keyboard("Employment");
    await user.tab();
    expect(within(recordsForm).getByRole("button", { name: "Send request" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(api.called(FILE_ROUTE)).toHaveLength(1));
  });

  it("works at 320px and has no axe violations, with an issued request", async () => {
    vi.stubGlobal("innerWidth", 320);
    window.dispatchEvent(new Event("resize"));
    openPage({ [LIST_ROUTE]: { status: 200, body: [issued(), request({ requestId: "r-2" })] } });
    await screen.findByText("vc-8f2k1");
    await expectNoA11yViolations(document.body);
  });

  it("AC-FORM-005.4: has no axe violations with the confirmation open", async () => {
    const { user } = openPage();
    await fill(user, "Honorable Dismissal", "Transfer");
    await screen.findByRole("dialog", { name: "Request honorable dismissal?" });
    await expectNoA11yViolations(document.body);
  });
});
