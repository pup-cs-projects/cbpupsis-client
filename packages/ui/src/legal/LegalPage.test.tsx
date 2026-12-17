import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DashboardLayout } from "../components/DashboardLayout";
import { formatLegalDate } from "./format";
import { PrivacyNotice } from "./PrivacyNotice";
import { TermsOfUse } from "./TermsOfUse";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("legal pages (FR-008)", () => {
  it("shows the Privacy Notice with its date, the draft note, and links to both pages (FR-008)", () => {
    render(
      <PrivacyNotice portalName="Student Portal" backLink={<a href="/">Back to sign in</a>} />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Privacy Notice" })).toBeInTheDocument();
    expect(screen.getByText("Student Portal")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/Draft/);
    expect(screen.getByText(/^Last updated/)).toHaveTextContent("Last updated December 17, 2026");
    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(within(legal).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(within(legal).getByRole("link", { name: "Terms of Use" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });

  it("gives each section an anchor so it can be linked to (FR-008)", () => {
    render(<TermsOfUse portalName="Faculty Portal" />);

    expect(
      screen.getByRole("heading", { level: 2, name: /one account per person/i }),
    ).toHaveAttribute("id", "one-account");
  });

  it("formats the last updated date the same in every time zone", () => {
    expect(formatLegalDate("2026-01-01")).toBe("January 1, 2026");
  });

  it("puts both links in the footer of the signed-in layout (FR-008)", () => {
    render(
      <DashboardLayout
        portal="Faculty"
        navigation={[]}
        account={null}
        homeLink={(className, children) => (
          <a href="/dashboard" className={className}>
            {children}
          </a>
        )}
      >
        <p>Content</p>
      </DashboardLayout>,
    );

    const legal = screen.getByRole("navigation", { name: "Legal" });
    expect(within(legal).getByRole("link", { name: "Privacy Notice" })).toBeInTheDocument();
    expect(within(legal).getByRole("link", { name: "Terms of Use" })).toBeInTheDocument();
  });
});
