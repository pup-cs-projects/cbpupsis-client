import { mockApi } from "@cbpupsis/account/testing";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import indexHtml from "../../index.html?raw";
import { renderApp } from "./renderApp";

const canonical = () =>
  document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null;

describe("student portal search engine tags (FR-008)", () => {
  beforeEach(() => {
    // The build adds this from VITE_PUBLIC_SITE_URL; the test DOM starts without it.
    const link = document.createElement("link");
    link.rel = "canonical";
    link.href = "https://student.example.org/";
    document.head.append(link);
  });

  afterEach(() => {
    document.head.querySelectorAll('link[rel="canonical"]').forEach((link) => link.remove());
    vi.unstubAllGlobals();
  });

  it("has the Open Graph tags, with the title and description (FR-008)", () => {
    const doc = new DOMParser().parseFromString(indexHtml, "text/html");
    const og = (property: string) =>
      doc.querySelector(`meta[property="og:${property}"]`)?.getAttribute("content");
    expect(og("type")).toBe("website");
    expect(og("title")).toBe("Student Portal | CBPUPSIS");
    expect(og("description")).toMatch(/Student Portal/);
    expect(doc.querySelector('meta[name="description"]')?.getAttribute("content")).toMatch(
      /Student Portal/,
    );
  });

  it("points the canonical link at the public page showing (FR-008)", async () => {
    mockApi({});
    renderApp("/terms");
    await screen.findByRole("heading", { level: 1, name: "Terms of Use" });

    await waitFor(() => expect(canonical()).toBe("https://student.example.org/terms"));
  });
});
