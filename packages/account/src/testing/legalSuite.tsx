import { screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SIGNED_IN_ROBOTS } from "../layout/useSearchEngineTags";
import { mockApi } from "./mockApi";
import type { PortalFixtures } from "./portal";

/** The `content` of index.html's `<meta name="robots">`, or null when it has none. */
function robotsIn(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.querySelector('meta[name="robots"]')?.getAttribute("content") ?? null;
}

const robotsNow = () =>
  document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content ?? null;

async function expectNoAxeViolations() {
  const results = await axe.run(document.body, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

/**
 * FR-008 in each portal, through its own router: the public /privacy and /terms pages, the links
 * to them on sign-in, and the robots tag before and after sign-in.
 */
export function legalSuite(
  {
    session,
    renderApp,
    LOGOUT_ROUTE,
    ME_ROUTE,
    PORTAL_HEADING,
    SIGNED_IN_TEXT,
    me,
    signInDirectly,
  }: PortalFixtures,
  {
    indexHtml,
    indexable,
  }: {
    /** The portal's index.html as text (`import indexHtml from "../../index.html?raw"`). */
    indexHtml: string;
    /** True for the student portal, the only one search engines may list. */
    indexable: boolean;
  },
) {
  const portalRobots = indexable ? "index, follow" : "noindex, nofollow";

  beforeEach(() => {
    // The tag index.html puts in the head; the test DOM starts without it.
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = robotsIn(indexHtml) ?? "";
    document.head.append(meta);
    // axe-core asks for a canvas context, which jsdom does not implement.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  afterEach(async () => {
    mockApi({ [LOGOUT_ROUTE]: { status: 204 } });
    await session.signOut();
    document.head.querySelectorAll('meta[name="robots"]').forEach((meta) => meta.remove());
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("privacy notice and terms of use (FR-008)", () => {
    it("opens /privacy without signing in, with every part RA 10173 asks for (FR-008)", async () => {
      mockApi({});
      renderApp("/privacy");

      expect(
        await screen.findByRole("heading", { level: 1, name: "Privacy Notice" }),
      ).toBeInTheDocument();
      for (const heading of [
        /who runs cbpupsis/i,
        /what each portal collects/i,
        /why we need your data/i,
        /faculty evaluations are anonymous/i,
        /who receives your data/i,
        /how we protect your record/i,
        /how long it is kept/i,
        /your rights/i,
        /how to ask for a copy or a correction/i,
        /contact us/i,
      ])
        expect(screen.getByRole("heading", { level: 2, name: heading })).toBeInTheDocument();
      expect(screen.getByText(/^Resend, to send email/)).toBeInTheDocument();
      expect(screen.getByText(/^Xendit, to take online payments/)).toBeInTheDocument();
      expect(screen.getAllByText(/National Privacy Commission/).length).toBeGreaterThan(0);
      expect(screen.getByText(/^Last updated/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/");
      expect(document.title).toBe("Privacy Notice | CBPUPSIS");
    });

    it("opens /terms without signing in, with its last updated date (FR-008)", async () => {
      mockApi({});
      renderApp("/terms");

      expect(
        await screen.findByRole("heading", { level: 1, name: "Terms of Use" }),
      ).toBeInTheDocument();
      for (const heading of [
        /who may use each portal/i,
        /one account per person/i,
        /acceptable use/i,
        /using each feature properly/i,
        /what happens on misuse/i,
        /official records/i,
        /system availability and maintenance/i,
        /support and help/i,
      ])
        expect(screen.getByRole("heading", { level: 2, name: heading })).toBeInTheDocument();
      expect(screen.getAllByText(/Student Handbook 2019/).length).toBeGreaterThan(0);
      expect(screen.getByText(/^Last updated/)).toBeInTheDocument();
    });

    it("leads back to the dashboard when opened while signed in (FR-008)", async () => {
      mockApi({ [ME_ROUTE]: { status: 200, body: me } });
      signInDirectly();
      renderApp("/privacy");

      expect(await screen.findByRole("link", { name: "Back to dashboard" })).toHaveAttribute(
        "href",
        "/dashboard",
      );
    });

    it("links both pages from the sign-in footer and the line under the sign-in button (FR-008)", async () => {
      mockApi({});
      renderApp("/");
      await screen.findByRole("heading", { name: new RegExp(PORTAL_HEADING, "i") });

      const footer = screen.getByRole("contentinfo");
      expect(within(footer).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
        "href",
        "/privacy",
      );
      expect(within(footer).getByRole("link", { name: "Terms of Use" })).toHaveAttribute(
        "href",
        "/terms",
      );

      const agreement = screen.getByText(/By signing in, you agree to the/);
      expect(agreement).toHaveTextContent(
        "By signing in, you agree to the Terms of Use and the Privacy Notice.",
      );
      expect(within(agreement).getByRole("link", { name: "Terms of Use" })).toHaveAttribute(
        "href",
        "/terms",
      );
      expect(within(agreement).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
        "href",
        "/privacy",
      );
      expect(screen.getByLabelText(/^Password/)).toHaveAttribute(
        "autocomplete",
        "current-password",
      );
    });

    it.each(["/privacy", "/terms"])(
      "%s works at 320px wide and passes the axe check (FR-008)",
      async (path) => {
        vi.stubGlobal("innerWidth", 320);
        window.dispatchEvent(new Event("resize"));
        mockApi({});
        renderApp(path);
        await screen.findByRole("heading", { level: 1 });

        await expectNoAxeViolations();
      },
    );
  });

  describe("robots tag (FR-008)", () => {
    it(`index.html says "${portalRobots}" (FR-008)`, () => {
      expect(robotsIn(indexHtml)).toBe(portalRobots);
    });

    it(`keeps "${portalRobots}" on the sign-in page (FR-008)`, async () => {
      mockApi({});
      renderApp("/");
      await screen.findByRole("heading", { name: new RegExp(PORTAL_HEADING, "i") });

      expect(robotsNow()).toBe(portalRobots);
    });

    it("says noindex once signed in, and goes back after sign-out (FR-008)", async () => {
      mockApi({ [ME_ROUTE]: { status: 200, body: me } });
      signInDirectly();
      renderApp("/dashboard");
      await screen.findAllByText(SIGNED_IN_TEXT);
      await waitFor(() => expect(robotsNow()).toBe(SIGNED_IN_ROBOTS));

      mockApi({ [LOGOUT_ROUTE]: { status: 204 } });
      await session.signOut();
      await waitFor(() => expect(robotsNow()).toBe(portalRobots));
    });
  });

  describe("sign-out (FR-008)", () => {
    it("clears sessionStorage, where the pending payment id lives (FR-008)", async () => {
      mockApi({ [ME_ROUTE]: { status: 200, body: me }, [LOGOUT_ROUTE]: { status: 204 } });
      signInDirectly();
      sessionStorage.setItem("pending-payment", "pay-1");

      await session.signOut();

      expect(sessionStorage.length).toBe(0);
    });
  });
}
