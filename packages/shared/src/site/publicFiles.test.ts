import { describe, expect, it } from "vitest";

import { normalizeSiteUrl, publicFiles, robotsTxt, securityTxt, sitemapXml } from "./publicFiles";

const siteUrl = "https://student.example.org";
const builtAt = new Date("2026-12-17T08:00:00.000Z");

describe("robots.txt (FR-008)", () => {
  it("lets crawlers list only the student sign-in, privacy, and terms pages, and names the sitemap", () => {
    expect(robotsTxt({ indexable: true, siteUrl })).toBe(
      [
        "User-agent: *",
        "Allow: /$",
        "Allow: /privacy",
        "Allow: /terms",
        "Disallow: /",
        "",
        "Sitemap: https://student.example.org/sitemap.xml",
        "",
      ].join("\n"),
    );
  });

  it("keeps every crawler out of the faculty, admin, and superadmin portals", () => {
    expect(robotsTxt({ indexable: false, siteUrl })).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("sitemap.xml (FR-008)", () => {
  it("lists exactly three URLs: sign-in, /privacy, and /terms", () => {
    const xml = sitemapXml({ siteUrl });
    const locations = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
    expect(locations).toEqual([
      "https://student.example.org/",
      "https://student.example.org/privacy",
      "https://student.example.org/terms",
    ]);
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
  });

  it("is built for the student portal only", () => {
    expect(Object.keys(publicFiles({ indexable: true, siteUrl, builtAt }))).toEqual([
      "robots.txt",
      "sitemap.xml",
      ".well-known/security.txt",
    ]);
    expect(Object.keys(publicFiles({ indexable: false, siteUrl, builtAt }))).toEqual([
      "robots.txt",
      ".well-known/security.txt",
    ]);
  });
});

describe("security.txt (FR-008)", () => {
  it("names the contact, expires a year after the build, and points the policy at /privacy", () => {
    expect(securityTxt({ siteUrl, builtAt }).split("\n")).toEqual([
      "Contact: mailto:icto-admin@pup.edu.ph",
      "Expires: 2027-12-17T08:00:00.000Z",
      "Preferred-Languages: en, fil",
      "Policy: https://student.example.org/privacy",
      "Canonical: https://student.example.org/.well-known/security.txt",
      "",
    ]);
  });
});

describe("VITE_PUBLIC_SITE_URL", () => {
  it("drops a trailing slash and keeps a path", () => {
    expect(normalizeSiteUrl("https://student.example.org/")).toBe(siteUrl);
    expect(normalizeSiteUrl(" https://example.org/portal/ ")).toBe("https://example.org/portal");
  });

  it("refuses a value that is not an absolute http(s) URL", () => {
    expect(() => normalizeSiteUrl("student.example.org")).toThrow(/absolute URL/);
    expect(() => normalizeSiteUrl("ftp://example.org")).toThrow(/https/);
    expect(() => normalizeSiteUrl("https://example.org/?a=1")).toThrow(/query/);
  });
});
