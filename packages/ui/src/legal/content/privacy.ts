import type { LegalDocument } from "./types";

// The Privacy Notice. It follows the structure and tone of the BA's source document ("CBPUPSIS
// Privacy Policy, Terms of Use, & Email Templates"), with every statement checked against what
// the system does. Keep the section ids: other pages and security.txt link to them.
// It covers what RA 10173 Sections 16 and 18 ask for: who controls the data and how to reach the
// Data Protection Officer, what each portal collects and why, who receives it (processors
// included), how long it is kept, the data subject's rights, and how to use them.
// The DPO and ICTO addresses and the office address await the BA's confirmation, so `draft`
// stays true until then.

/** Where people send privacy requests. Awaiting the BA's confirmation. */
export const DPO_EMAIL = "dpo@pup.edu.ph";

/** Where people report a problem with their account. Awaiting the BA's confirmation. */
export const ICTO_EMAIL = "icto@pup.edu.ph";

/** The Data Protection Office, as the source document gives it. Awaiting the BA's confirmation. */
const DPO_OFFICE = "Ground Floor, South Wing, Main Academic Building, PUP Sta. Mesa, Manila";

export const privacyNotice: LegalDocument = {
  title: "Privacy Notice",
  lastUpdated: "2026-12-18",
  draft: true,
  intro: [
    "The Polytechnic University of the Philippines (PUP) collects only the information it needs for your enrollment, academic records, fees, and graduation. PUP does not sell your personal data to anyone, and it protects your data with encryption and access controls, as the Data Privacy Act of 2012 (Republic Act No. 10173) requires.",
    "This notice explains how the Cloud-Based PUP Student Information System (CBPUPSIS) collects, uses, shares, and keeps your personal data, and what you can do about it.",
  ],
  sections: [
    {
      id: "who-we-are",
      heading: "Who runs CBPUPSIS",
      paragraphs: [
        "CBPUPSIS is run for the Polytechnic University of the Philippines (PUP), which decides what personal data the system holds and why. PUP is the personal information controller.",
        `For any question about your personal data, write to PUP's Data Protection Officer at ${DPO_EMAIL}, or visit the Data Protection Office, ${DPO_OFFICE}.`,
      ],
    },
    {
      id: "what-we-collect",
      heading: "What each portal collects",
      paragraphs: [
        "We collect only information directly connected to your studies or your work at PUP. Each portal collects only what its users need:",
      ],
      items: [
        "Student Portal: your identity (full name, student number such as 2026-10492-MN-0, birthdate, sex, and civil status), your contact details (personal email, mobile number, home and current address, and your emergency contacts), your profile photo, your academic history (program, year level, enrolled subjects, class schedule, grades, and academic standing), your fees and payments, and your answers to faculty evaluations.",
        "Faculty Portal: your name, employee number, university email, the sections you teach, and the grades you submit.",
        "Admin Portal: your name, university email, position, and office, and the requests you approve or deny.",
        "Superadmin Portal: your name, university email, and two-step sign-in setup.",
        "Every portal: when and from where you sign in (date, time, IP address, and browser).",
      ],
    },
    {
      id: "why-we-use-it",
      heading: "Why we need your data",
      paragraphs: ["Under RA 10173, PUP uses your data only for legitimate school purposes:"],
      items: [
        "Academic administration: to enroll you in subjects, check prerequisites and your allowed load, record grades and compute your academic standing, issue your Certificate of Registration (CoR), assess and collect fees, and send you notices about your account and your requests.",
        "Safety: to reach your emergency contact if you have an accident or a medical emergency, or during a campus safety advisory.",
        "Running each office: to assign faculty to classes, and to limit each official to the records of their own department, college, or office, with a record of each decision they make.",
        "Protecting the system: to keep accounts safe, stop automated misuse such as scripts that flood enrollment, detect changes nobody was allowed to make, and investigate misuse.",
      ],
    },
    {
      id: "evaluation-anonymity",
      heading: "Faculty evaluations are anonymous",
      paragraphs: [
        "When you evaluate your teachers at the end of a term, CBPUPSIS keeps the fact that you answered and your answers as two separate records that are not linked to each other. The system knows you finished an evaluation, but not which answers are yours.",
        "Your faculty member, and the Chairperson and Dean over the subject, see only the totals for each question and the written comments in random order. They see nothing but the number of answers until at least five students in the section have answered, so a small class cannot single you out. No one can see which student gave which rating or comment.",
        "Comments are shown word for word, so do not write your name or anything that identifies you in them.",
      ],
    },
    {
      id: "who-receives-it",
      heading: "Who receives your data",
      paragraphs: [
        "Inside PUP, only the people who need your record for their university work can see it, such as your faculty members, your Department Chairperson and Dean, the Office of the University Registrar, and the Finance office.",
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
        "PUP shares personal data with government agencies, such as the Commission on Higher Education (CHED), UniFAST, and the Professional Regulation Commission (PRC), only when the law requires it. PUP does not sell personal data.",
      ],
    },
    {
      id: "how-we-protect-it",
      heading: "How we protect your record",
      paragraphs: [],
      items: [
        "Encryption: every connection to CBPUPSIS is encrypted, and our hosting providers encrypt the stored database and uploaded files.",
        "Hidden passwords: your password is stored only in a scrambled, one-way form. No one, not even PUP staff or system administrators, can read it.",
        "Two-step sign-in: the Faculty, Admin, and Superadmin portals ask for a code from an authenticator app (or, in the Admin Portal, a security key) after the password. Faculty members also get ten single-use recovery codes in case they lose their phone. Students sign in with their student number, birthdate, and password.",
        "Automatic account lock: after 5 wrong passwords or codes within 15 minutes, the account locks for 15 minutes, to stop anyone from guessing a password.",
        "Automatic sign-out: a session ends after 15 minutes without activity. When you change or reset your password, every other session on your account is signed out.",
        "Activity records: the system records who did what, and when, whenever grades are saved or submitted, a class section or schedule changes, or a profile is updated. These records cannot be edited or deleted through the system, so no one can make secret changes.",
        "Limited access: each person sees only the records their role and office need.",
      ],
    },
    {
      id: "how-long",
      heading: "How long it is kept",
      paragraphs: [
        "Your academic record (enrollment, grades, standing, and transcript) is a permanent university record, kept as the PUP Student Handbook 2019 and the National Archives of the Philippines Act of 2007 (RA 9470) require.",
        "Payment records are kept as long as government auditing rules require. Sign-in records and activity records are kept as security records; PUP will post their deletion schedule here once it is set. Backups of the database are kept for 30 days. Emails at Resend are kept for 30 days.",
        "Short-lived access ends on its own: a password reset link works once and expires after 24 hours, a temporary password from the system administrator expires after 7 days, and a session ends after 15 minutes without activity.",
        "When a record no longer has to be kept, it is deleted or made anonymous.",
      ],
    },
    {
      id: "your-rights",
      heading: "Your rights",
      paragraphs: ["Under RA 10173, you have the right to:"],
      items: [
        "be informed of how your personal data is used, which this notice does;",
        "access your personal data and get a copy of it; you can see your profile, schedule, grades, and fees anytime in your portal;",
        "correct any of it that is wrong or incomplete;",
        "object to its use, where the law does not require PUP to use it;",
        "have it erased or blocked when it is no longer needed, was collected unlawfully, or is used without a lawful reason;",
        "get the data you gave PUP in an electronic format you can reuse (data portability);",
        "complain to the National Privacy Commission (privacy.gov.ph) if you believe your rights were violated.",
      ],
    },
    {
      id: "how-to-ask",
      heading: "How to ask for a copy or a correction",
      paragraphs: [
        `Email the Data Protection Officer at ${DPO_EMAIL} from the email address on your account. Include your full name, your student or employee number, and what you want: a copy of your data, a correction, an objection, or erasure. PUP answers within 15 working days.`,
        "You can correct your own contact details and emergency contacts on your profile page. Your name, birthdate, and other locked details are corrected through a record correction request from your profile page. A grade is corrected only through the grade correction process in the Student Handbook 2019.",
      ],
    },
    {
      id: "contact-us",
      heading: "Contact us",
      paragraphs: ["Have a question about your data privacy? Reach out:"],
      items: [
        `PUP Data Protection Officer: ${DPO_EMAIL}`,
        `Data Protection Office: ${DPO_OFFICE}`,
        `CBPUPSIS technical support (PUP ICTO): ${ICTO_EMAIL}`,
        "National Privacy Commission: privacy.gov.ph, complaints@privacy.gov.ph",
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
