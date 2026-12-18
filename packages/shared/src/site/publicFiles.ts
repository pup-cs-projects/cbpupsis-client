// The public files search engines and security researchers read (FR-008): robots.txt,
// sitemap.xml, and security.txt. Built per portal at build time from VITE_PUBLIC_SITE_URL,
// because sitemaps and security.txt need absolute URLs. Plain strings, so they test without Vite.

/** Where security problems are reported. The CBPUPSIS team reads this mailbox. */
export const SECURITY_CONTACT = "mailto:icto-admin@pup.edu.ph";

/** The pages a search engine may list on the student portal, and nowhere else. */
export const PUBLIC_PAGES = ["/", "/privacy", "/terms"] as const;

/**
 * The site URL with no trailing slash, such as `https://student.cbpupsis.org`. Throws on
 * anything that is not an absolute http(s) URL, so a typo fails the build, not the sitemap.
 */
export function normalizeSiteUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(
      `VITE_PUBLIC_SITE_URL must be an absolute URL, such as https://example.org, not "${value}".`,
    );
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(`VITE_PUBLIC_SITE_URL must start with https://, not "${value}".`);
  if (url.search || url.hash)
    throw new Error(`VITE_PUBLIC_SITE_URL must not have a query or a fragment: "${value}".`);
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

/**
 * robots.txt. Only the student portal is indexable, and then only sign-in and the two legal
 * pages (`/$` is sign-in alone). The other portals tell every crawler to stay out.
 */
export function robotsTxt({ indexable, siteUrl }: { indexable: boolean; siteUrl: string }) {
  if (!indexable) return "User-agent: *\nDisallow: /\n";
  return [
    "User-agent: *",
    "Allow: /$",
    "Allow: /privacy",
    "Allow: /terms",
    "Disallow: /",
    "",
    `Sitemap: ${siteUrl}/sitemap.xml`,
    "",
  ].join("\n");
}

/** sitemap.xml for an indexable portal: exactly its public pages. */
export function sitemapXml({ siteUrl }: { siteUrl: string }) {
  const urls = PUBLIC_PAGES.map((path) => `  <url><loc>${siteUrl}${path}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

/**
 * security.txt (RFC 9116), served at /.well-known/security.txt. `Expires` is a year after the
 * build, so every deploy renews it.
 */
export function securityTxt({ siteUrl, builtAt }: { siteUrl: string; builtAt: Date }) {
  const expires = new Date(builtAt);
  expires.setUTCFullYear(expires.getUTCFullYear() + 1);
  return [
    `Contact: ${SECURITY_CONTACT}`,
    `Expires: ${expires.toISOString()}`,
    "Preferred-Languages: en, fil",
    `Policy: ${siteUrl}/privacy`,
    `Canonical: ${siteUrl}/.well-known/security.txt`,
    "",
  ].join("\n");
}

/** Every public file of one portal, keyed by the path it is served at (no leading slash). */
export function publicFiles({
  indexable,
  siteUrl,
  builtAt,
}: {
  indexable: boolean;
  siteUrl: string;
  builtAt: Date;
}): Record<string, string> {
  return {
    "robots.txt": robotsTxt({ indexable, siteUrl }),
    ...(indexable ? { "sitemap.xml": sitemapXml({ siteUrl }) } : {}),
    ".well-known/security.txt": securityTxt({ siteUrl, builtAt }),
  };
}
