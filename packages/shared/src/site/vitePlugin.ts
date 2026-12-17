import type { HtmlTagDescriptor, Plugin } from "vite";

import { normalizeSiteUrl, publicFiles } from "./publicFiles.ts";

/**
 * Builds one portal's public files from VITE_PUBLIC_SITE_URL (FR-008): robots.txt,
 * .well-known/security.txt, and for the indexable student portal sitemap.xml, plus the
 * canonical link and the absolute Open Graph URL and image in index.html.
 *
 * A production build without VITE_PUBLIC_SITE_URL fails, so no portal ships a sitemap or
 * security.txt that points at localhost. The dev server serves the same files at the same paths.
 *
 * Imported by each app's vite.config.ts with a relative path, so the config bundles it.
 */
export function publicSite({ indexable }: { indexable: boolean }): Plugin {
  let siteUrl = "";
  let files: Record<string, string> = {};

  return {
    name: "cbpupsis-public-site",

    configResolved(config) {
      const configured = config.env.VITE_PUBLIC_SITE_URL as string | undefined;
      if (configured) {
        siteUrl = normalizeSiteUrl(configured);
      } else if (config.command === "build") {
        throw new Error(
          "VITE_PUBLIC_SITE_URL is not set. A production build needs the portal's public URL, such as https://example.org, for robots.txt, sitemap.xml, and security.txt. See .env.example.",
        );
      } else {
        siteUrl = `http://localhost:${config.server.port ?? 5173}`;
      }
      files = publicFiles({ indexable, siteUrl, builtAt: new Date() });
    },

    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "").split("?")[0].replace(/^\//, "");
        const body = files[path];
        if (body === undefined) return next();
        response.setHeader(
          "Content-Type",
          path.endsWith(".xml") ? "application/xml; charset=utf-8" : "text/plain; charset=utf-8",
        );
        response.end(body);
      });
    },

    transformIndexHtml(): HtmlTagDescriptor[] {
      if (!indexable) return [];
      return [
        { tag: "link", attrs: { rel: "canonical", href: `${siteUrl}/` }, injectTo: "head" },
        { tag: "meta", attrs: { property: "og:url", content: `${siteUrl}/` }, injectTo: "head" },
        {
          tag: "meta",
          attrs: { property: "og:image", content: `${siteUrl}/assets/obelisk.webp` },
          injectTo: "head",
        },
      ];
    },

    generateBundle() {
      for (const [fileName, source] of Object.entries(files))
        this.emitFile({ type: "asset", fileName, source });
    },
  };
}
