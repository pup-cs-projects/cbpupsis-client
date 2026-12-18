import { mockApi } from "@cbpupsis/account/testing";
import { ApiError } from "@cbpupsis/shared/api";
import type { Petition, PetitionPage } from "@cbpupsis/shared/forms/petitions";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { session } from "../../lib/auth";
import { expectNoA11yViolations } from "../../test/axe";
import { me, ME_ROUTE, signInDirectly } from "../../test/fixtures";
import { renderApp } from "../../test/renderApp";
import { petitionsDataSource } from "./usePetitions";

const appeal: Petition = {
  id: "70000000-0000-4000-8000-000000000001",
  kind: "GRADE_APPEAL",
  subject: "Grade appeal: COMP 016",
  filedAt: "2026-07-03T02:00:00Z",
  status: "PENDING_REVIEW",
  step: "PENDING_CHAIR",
  decidedAt: null,
  remarks: null,
};
const addDrop: Petition = {
  id: "70000000-0000-4000-8000-000000000002",
  kind: "ADD_DROP",
  subject: "Add and drop, 2026-2027-first: COMP 101",
  filedAt: "2026-07-02T02:00:00Z",
  status: "APPROVED",
  step: null,
  decidedAt: "2026-07-05T02:00:00Z",
  remarks: "Approved by the department.",
};
const shift: Petition = {
  id: "70000000-0000-4000-8000-000000000003",
  kind: "SHIFT",
  subject: "Shift to BSIT",
  filedAt: "2026-07-01T02:00:00Z",
  status: "SUBMITTED",
  step: null,
  decidedAt: null,
  remarks: null,
};

function pageOf(items: Petition[], total = items.length): PetitionPage {
  return { items, total, limit: 20, offset: 0 };
}

function openPage(list: (typeof petitionsDataSource)["list"]) {
  const spy = vi.spyOn(petitionsDataSource, "list").mockImplementation(list);
  signInDirectly();
  mockApi({ [ME_ROUTE]: { status: 200, body: me } });
  renderApp("/petitions");
  return { list: spy, user: userEvent.setup() };
}

afterEach(() => {
  session.signOut();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PetitionsPage (US-FORM-003)", () => {
  it("AC-FORM-003.1: lists each request with kind, subject, filing date, and status, in the API's order", async () => {
    openPage(() => Promise.resolve(pageOf([appeal, addDrop])));
    const first = await screen.findByRole("article", { name: "Grade appeal: COMP 016" });
    expect(first).toHaveTextContent("Grade appeal");
    expect(first).toHaveTextContent("Pending review");
    expect(first).toHaveTextContent(/Filed:/);
    const articles = screen.getAllByRole("article");
    expect(articles.map((article) => article.getAttribute("aria-label"))).toEqual([
      "Grade appeal: COMP 016",
      "Add and drop, 2026-2027-first: COMP 101",
    ]);
    await expectNoA11yViolations(document.body);
  });

  it("AC-FORM-003.2: a decided request shows its decision date and remarks", async () => {
    openPage(() => Promise.resolve(pageOf([addDrop])));
    const item = await screen.findByRole("article", { name: addDrop.subject });
    expect(item).toHaveTextContent("Approved");
    expect(item).toHaveTextContent(/Decided:/);
    expect(item).toHaveTextContent("Approved by the department.");
    expect(item.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

  it("AC-FORM-003.3: a request in a route shows its step in words", async () => {
    openPage(() => Promise.resolve(pageOf([appeal])));
    const item = await screen.findByRole("article", { name: appeal.subject });
    expect(item).toHaveTextContent("Step: Waiting for the Department Chair");
  });

  it("AC-FORM-003.4: changing the kind or status filter reloads the list", async () => {
    const view = openPage((query) =>
      Promise.resolve(pageOf(query.kind === "ADD_DROP" ? [addDrop] : [appeal, addDrop])),
    );
    await screen.findByRole("article", { name: appeal.subject });
    await view.user.selectOptions(screen.getByLabelText("Kind"), "ADD_DROP");
    await waitFor(() => expect(screen.queryByRole("article", { name: appeal.subject })).toBeNull());
    expect(view.list).toHaveBeenLastCalledWith(
      { kind: "ADD_DROP", limit: 20, offset: 0 },
      expect.anything(),
    );
    await view.user.selectOptions(screen.getByLabelText("Status"), "APPROVED");
    await waitFor(() =>
      expect(view.list).toHaveBeenLastCalledWith(
        { kind: "ADD_DROP", status: "APPROVED", limit: 20, offset: 0 },
        expect.anything(),
      ),
    );
  });

  it("AC-FORM-003.4: Clear filters brings the full list back", async () => {
    const view = openPage((query) =>
      Promise.resolve(pageOf(query.status === "APPROVED" ? [addDrop] : [appeal, addDrop])),
    );
    await screen.findByRole("article", { name: appeal.subject });
    await view.user.selectOptions(screen.getByLabelText("Status"), "APPROVED");
    await waitFor(() => expect(screen.queryByRole("article", { name: appeal.subject })).toBeNull());
    await view.user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("article", { name: appeal.subject })).toBeInTheDocument();
    expect(view.list).toHaveBeenLastCalledWith({ limit: 20, offset: 0 }, expect.anything());
    expect(screen.getByLabelText("Status")).toHaveValue("");
  });

  it("AC-FORM-003.5: with no requests, says so and links to the add and drop, grade appeal, and standing appeal forms", async () => {
    openPage(() => Promise.resolve(pageOf([])));
    expect(await screen.findByText("You have not filed any requests yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add or drop courses" })).toHaveAttribute(
      "href",
      "/enrollment/add-drop",
    );
    expect(screen.getByRole("link", { name: "Appeal a grade" })).toHaveAttribute(
      "href",
      "/forms/grade-appeal",
    );
    expect(screen.getByRole("link", { name: "Appeal your standing" })).toHaveAttribute(
      "href",
      "/standing",
    );
    await expectNoA11yViolations(document.body);
  });

  it("shows a filtered empty message, never a blank list", async () => {
    const view = openPage((query) => Promise.resolve(pageOf(query.kind ? [] : [appeal])));
    await screen.findByRole("article", { name: appeal.subject });
    await view.user.selectOptions(screen.getByLabelText("Kind"), "WAIVER");
    expect(await screen.findByText(/No requests match these filters/)).toBeInTheDocument();
  });

  it("AC-FORM-003.7: each item links to its own form, and the page has no submit form", async () => {
    openPage(() => Promise.resolve(pageOf([appeal, addDrop])));
    await screen.findByRole("article", { name: appeal.subject });
    expect(
      screen.getByRole("link", { name: `Open the form for ${appeal.subject}` }),
    ).toHaveAttribute("href", `/forms/grade-appeal?appealId=${appeal.id}`);
    expect(
      screen.getByRole("link", { name: `Open the form for ${addDrop.subject}` }),
    ).toHaveAttribute("href", "/enrollment/add-drop");
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.queryByRole("button", { name: /submit|send|file/i })).toBeNull();
  });

  it("renders a kind it does not know yet with its raw label", async () => {
    openPage(() => Promise.resolve(pageOf([shift])));
    const item = await screen.findByRole("article", { name: shift.subject });
    expect(item).toHaveTextContent("SHIFT");
    expect(item).toHaveTextContent("Submitted");
    expect(within(item).queryByRole("link")).toBeNull();
  });

  it("shows a loading message", async () => {
    openPage(() => new Promise<never>(() => {}));
    expect(await screen.findByText("Loading your requests")).toBeInTheDocument();
  });

  it("shows an error with a Retry button", async () => {
    let calls = 0;
    const view = openPage(() =>
      ++calls === 1
        ? Promise.reject(new ApiError(500, "INTERNAL", { detail: "Server error." }))
        : Promise.resolve(pageOf([appeal])),
    );
    expect(await screen.findByText(/couldn't load your requests/)).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("article", { name: appeal.subject })).toBeInTheDocument();
  });

  it("pages through more than 20 requests", async () => {
    const view = openPage((query) =>
      Promise.resolve({
        items: [query.offset ? addDrop : appeal],
        total: 25,
        limit: 20,
        offset: query.offset ?? 0,
      }),
    );
    await screen.findByRole("article", { name: appeal.subject });
    await view.user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("article", { name: addDrop.subject })).toBeInTheDocument();
    expect(view.list).toHaveBeenLastCalledWith({ limit: 20, offset: 20 }, expect.anything());
  });

  it("the sidebar has a My requests link", async () => {
    const view = openPage(() => Promise.resolve(pageOf([appeal])));
    await screen.findByRole("article", { name: appeal.subject });
    const nav = screen.getByRole("navigation", { name: "Student modules" });
    const section = within(nav).getByRole("button", { name: "Forms & Requests" });
    if (section.getAttribute("aria-expanded") !== "true") await view.user.click(section);
    expect(await within(nav).findByRole("link", { name: "My requests" })).toHaveAttribute(
      "href",
      "/petitions",
    );
  });
});
