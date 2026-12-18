import type { ReactNode } from "react";

import type { LegalDocument } from "./content/types";
import { formatLegalDate } from "./format";
import { LegalLinks } from "./LegalLinks";
import { plainLegalLink, type RenderLegalLink } from "./links";

export interface LegalPageProps {
  /** The portal's name as people see it, such as "Student Portal". */
  portalName: string;
  /**
   * The way back: to sign-in for a visitor, to the dashboard once signed in. Rendered by the
   * portal, which knows its router and the session.
   */
  backLink?: ReactNode;
  renderLink?: RenderLegalLink;
}

/**
 * A public page of legal text. It needs no session, account provider, or router, so it opens
 * the same for a visitor and a signed-in user, and works at 320px.
 */
export function LegalPage({
  document: doc,
  portalName,
  backLink,
  renderLink = plainLegalLink,
}: LegalPageProps & { document: LegalDocument }) {
  return (
    <div className="text-brand-ink flex min-h-dvh flex-col bg-white">
      <a
        href="#legal-main"
        className="focus:text-brand-maroon sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="border-brand-border/30 flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b bg-white px-4 py-3 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/apple-touch-icon.png"
            alt=""
            width="48"
            height="48"
            className="size-10 shrink-0 sm:size-12"
          />
          <p className="text-brand-maroon min-w-0 leading-snug">
            <span className="block text-xl leading-none font-bold tracking-tight sm:text-2xl">
              CBPUPSIS
            </span>
            <span className="block text-xs font-medium sm:text-sm">{portalName}</span>
          </p>
        </div>
        {backLink}
      </header>
      <main
        id="legal-main"
        tabIndex={-1}
        className="flex-1 px-4 py-8 focus-visible:outline-none sm:px-8 sm:py-12"
      >
        <article aria-labelledby="legal-title" className="mx-auto w-full max-w-3xl">
          <h1
            id="legal-title"
            className="text-brand-maroon text-3xl leading-tight font-bold tracking-tight break-words sm:text-4xl"
          >
            {doc.title}
          </h1>
          <p className="text-brand-muted mt-2 text-sm">
            Last updated <time dateTime={doc.lastUpdated}>{formatLegalDate(doc.lastUpdated)}</time>
          </p>
          {doc.draft && (
            <p
              role="note"
              className="border-brand-gold/60 bg-brand-gold/10 mt-6 flex gap-3 rounded-xl border p-4 text-sm leading-relaxed"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="text-brand-maroon mt-0.5 size-5 shrink-0"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
              <span>
                <strong>Draft.</strong> This text is under review and will be replaced by the
                University's final version.
              </span>
            </p>
          )}
          <div className="mt-6 space-y-4 text-base leading-relaxed">
            {doc.intro.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          {doc.sections.map((section, index) => (
            <section key={section.id} aria-labelledby={section.id} className="mt-10">
              <h2
                id={section.id}
                className="text-brand-ink scroll-mt-4 text-xl font-bold tracking-tight"
              >
                {index + 1}. {section.heading}
              </h2>
              <div className="mt-3 space-y-3 text-base leading-relaxed">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="break-words">
                    {paragraph}
                  </p>
                ))}
                {section.items && (
                  <ul className="list-disc space-y-2 pl-6">
                    {section.items.map((item) => (
                      <li key={item} className="break-words">
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
                {section.after?.map((paragraph) => (
                  <p key={paragraph} className="break-words">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </article>
      </main>
      <footer className="text-brand-footer-text border-brand-border/30 flex shrink-0 flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t px-4 py-4 text-sm font-semibold sm:px-8">
        <p>© 2026 Polytechnic University of the Philippines</p>
        <LegalLinks renderLink={renderLink} />
      </footer>
    </div>
  );
}
