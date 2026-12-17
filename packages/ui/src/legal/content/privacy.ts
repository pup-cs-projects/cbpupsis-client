import type { LegalDocument } from "./types";

// PLACEHOLDER TEXT. The BA (Angelica) replaces these words with the approved Privacy Notice and
// sets `draft` to false. Keep the section ids: other pages and security.txt link to them.
// It covers what RA 10173 Sections 16 and 18 ask for: who controls the data and how to reach the
// Data Protection Officer, what each portal collects and why, who receives it (processors
// included), how long it is kept, the data subject's rights, and how to use them.

/** Where people send privacy requests. PLACEHOLDER: the BA confirms the DPO's address. */
export const DPO_EMAIL = "dpo@pup.edu.ph";

export const privacyNotice: LegalDocument = {
  title: "Privacy Notice",
  lastUpdated: "2026-12-17",
  draft: true,
  intro: [
    "This notice explains how the Cloud-Based PUP Student Information System (CBPUPSIS) collects, uses, shares, and keeps your personal data, and what you can do about it, as the Data Privacy Act of 2012 (Republic Act No. 10173) requires.",
  ],
  sections: [
    {
      id: "who-we-are",
      heading: "Who runs CBPUPSIS",
      paragraphs: [
        "CBPUPSIS is run for the Polytechnic University of the Philippines (PUP), which decides what personal data the system holds and why. PUP is the personal information controller.",
        `For any question about your personal data, write to PUP's Data Protection Officer at ${DPO_EMAIL}, or at the Data Protection Office, PUP A. Mabini Campus, Anonas Street, Sta. Mesa, Manila.`,
      ],
    },
    {
      id: "what-we-collect",
      heading: "What each portal collects, and why",
      paragraphs: ["Each portal collects only what its users need to do their work:"],
      items: [
        "Student Portal: your student number, name, birthdate, sex, contact details, address, profile photo, program and year level, enrollment and schedule, grades and academic standing, fees and payments, and your answers to faculty evaluations. PUP uses these to enroll you, keep your academic record, bill and receive fees, and send you notices.",
        "Faculty Portal: your name, employee number, university email, the sections you teach, and the grades you submit. PUP uses these to assign classes and record grades.",
        "Admin Portal: your name, university email, position, and office, and the requests you approve or deny. PUP uses these to limit each official to their own college or office and to keep a record of each decision.",
        "Superadmin Portal: your name, university email, and two-step sign-in setup. PUP uses these to protect the accounts that run the system.",
        "Every portal: when and from where you sign in (date, time, IP address, and browser). PUP uses these to keep accounts safe and to investigate misuse.",
      ],
    },
    {
      id: "who-receives-it",
      heading: "Who receives your data",
      paragraphs: [
        "Inside PUP, only the offices that need your data for their work can see it, such as your college, the Office of the University Registrar, and the Finance office.",
        "PUP also uses these service providers (personal information processors). Each one acts only on PUP's instructions under a written agreement:",
      ],
      items: [
        "Resend, to send email such as account notices and password reset links. It receives your email address and the message, and stores them in the United States for up to 30 days.",
        "Xendit, to take online payments. When you pay, it receives your name, email address, the amount, and a payment reference. You enter your card or e-wallet details on Xendit's own page; CBPUPSIS never sees or stores them.",
        "Amazon Web Services, which hosts CBPUPSIS in its Singapore region.",
        "Neon, which hosts the CBPUPSIS database.",
        "Google, only if you choose to connect Google Calendar. It then receives your class schedule.",
      ],
      after: [
        "PUP shares personal data with government agencies, such as the Commission on Higher Education, only when the law requires it. PUP does not sell personal data.",
      ],
    },
    {
      id: "how-long",
      heading: "How long it is kept",
      paragraphs: [
        "Your academic record (enrollment, grades, and standing) is a permanent university record, kept as the PUP Student Handbook 2019 and records laws require.",
        "Payment records are kept as long as government auditing rules require. Sign-in records are kept for one year. Backups of the database are kept for 30 days. Emails at Resend are kept for 30 days.",
        "When a record no longer has to be kept, it is deleted or made anonymous.",
      ],
    },
    {
      id: "your-rights",
      heading: "Your rights",
      paragraphs: ["Under RA 10173, you have the right to:"],
      items: [
        "be informed of how your personal data is used, which this notice does;",
        "access your personal data and get a copy of it;",
        "correct any of it that is wrong or incomplete;",
        "object to its use, where the law does not require PUP to use it;",
        "have it erased or blocked when it is no longer needed, was collected unlawfully, or is used without a lawful reason;",
        "complain to the National Privacy Commission (privacy.gov.ph) if you believe your rights were violated.",
      ],
    },
    {
      id: "how-to-ask",
      heading: "How to ask for a copy or a correction",
      paragraphs: [
        `Email the Data Protection Officer at ${DPO_EMAIL} from your university email. Include your full name, your student or employee number, and what you want: a copy of your data, a correction, an objection, or erasure. PUP answers within 15 working days.`,
        "You can correct your own contact details on your profile page. A grade is corrected only through the grade correction process in the Student Handbook 2019.",
      ],
    },
    {
      id: "changes",
      heading: "Changes to this notice",
      paragraphs: [
        "When this notice changes, the new version is posted here with a new date at the top.",
      ],
    },
  ],
};
