/** One numbered part of a legal page: a heading, its paragraphs, and an optional list. */
export interface LegalSection {
  /** Anchor id, so a section can be linked to, such as `/privacy#your-rights`. */
  id: string;
  heading: string;
  paragraphs: string[];
  items?: string[];
  /** Text after the list. */
  after?: string[];
}

/** A whole legal page as plain text, so the BA edits words without touching components. */
export interface LegalDocument {
  title: string;
  /** ISO date (YYYY-MM-DD) of the last change, shown as "Last updated". */
  lastUpdated: string;
  /**
   * True while the text is a placeholder awaiting the BA's final version. The page then says
   * so at the top, so nobody reads a draft as the University's final word.
   */
  draft: boolean;
  intro: string[];
  sections: LegalSection[];
}
