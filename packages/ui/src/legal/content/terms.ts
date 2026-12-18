import { ICTO_EMAIL } from "./privacy";
import type { LegalDocument } from "./types";

// The Terms of Use. It follows the structure and tone of the BA's source document ("CBPUPSIS
// Privacy Policy, Terms of Use, & Email Templates"), with every statement checked against what
// the system does. Keep the section ids: other pages link to them.
// It covers who may use each portal, one account per person, proper and forbidden use, what
// happens on misuse, that the records are official PUP records under the Student Handbook 2019,
// and the "last updated" date. The ICTO and Registrar contacts await the BA's confirmation, so
// `draft` stays true until then.

/** The Office of the University Registrar, as the source document gives it. To confirm. */
const REGISTRAR_CONTACT = "registrar@pup.edu.ph, Main Building, PUP Sta. Mesa, Manila";

export const termsOfUse: LegalDocument = {
  title: "Terms of Use",
  lastUpdated: "2026-12-18",
  draft: true,
  intro: [
    "CBPUPSIS is the official online portal of the Polytechnic University of the Philippines (PUP). By signing in, you agree to follow university rules, keep your password safe, respect other users, and never cheat, break in, or use bots. Breaking these rules can lead to disciplinary action under the PUP Student Handbook 2019 and to liability under Philippine law.",
    "These terms apply to everyone who signs in to the Cloud-Based PUP Student Information System (CBPUPSIS). By signing in, you agree to them and to the Privacy Notice.",
  ],
  sections: [
    {
      id: "who-may-use",
      heading: "Who may use each portal",
      paragraphs: ["Each portal is only for the people PUP gave an account to:"],
      items: [
        "Student Portal: students admitted to or enrolled at PUP, to enroll, see their schedule and grades, pay fees, and file requests and appeals.",
        "Faculty Portal: PUP faculty members with classes assigned to them, to see their class lists and submit grades within the grading period.",
        "Admin Portal: PUP officials and staff, such as Department Chairpersons, Deans, the University Registrar, and the Finance office, for the work their office does, such as deciding on overload and add/drop requests, appeals, and records.",
        "Superadmin Portal: the system administrators PUP names to run CBPUPSIS.",
      ],
    },
    {
      id: "one-account",
      heading: "One account per person",
      paragraphs: ["Your account is yours alone:"],
      items: [
        "Keep it secret: never share your password, sign-in codes, or recovery codes with friends, classmates, or family.",
        "No proxy sign-ins: do not let anyone else sign in as you, to enroll for you or to encode grades for you. You are responsible for everything done with your account.",
        "Use a strong password: at least 8 characters, with an uppercase letter, a lowercase letter, a number, and a symbol. A longer password is safer.",
        "Sign out when you finish, especially on a shared computer.",
        `Report a break-in: if you think someone else has used your account, change your password right away (this signs out every other session) and email PUP ICTO at ${ICTO_EMAIL}.`,
      ],
    },
    {
      id: "proper-use",
      heading: "Using each feature properly",
      paragraphs: [],
      items: [
        "Enrollment: enroll only in subjects your curriculum allows. The system checks prerequisites and your allowed load. If you need more units than your load allows, file an overload request; it needs your Dean's approval.",
        "Certificate of Registration (CoR): check your CoR as soon as you enroll. If something is wrong, file an add/drop request during the adjustment period, or ask the Office of the University Registrar. Anyone can check a printed CoR with the verification link on it.",
        "Grades: faculty members submit grades within the grading period. An Incomplete (INC) must be completed by the deadline the faculty member sets, at most one year after the grade is submitted. If it is not completed by then, it becomes 5.00 automatically.",
        "Grade appeals: if you think a grade is wrong, file a grade appeal in the Student Portal. It goes to your faculty member first, and to the Department Chairperson if the faculty member has not acted on it after 14 days.",
        "Fees: check your assessment and balance in the Student Portal. Free tuition under the Universal Access to Quality Tertiary Education Act (RA 10931) depends on your eligibility and academic standing, and your assessment shows what you still owe, if anything.",
      ],
    },
    {
      id: "acceptable-use",
      heading: "Acceptable use",
      paragraphs: ["Use CBPUPSIS only for your own studies or your official work. Do not:"],
      items: [
        "use bots, scripts, browser macros, or auto-clickers, for example to grab class slots during enrollment, or anything that reads the portals in bulk or slows them down for others;",
        "test the system for weaknesses, scan it, flood it with traffic, or try to get around sign-in, permissions, or any other security control;",
        "change, forge, or tamper with grades, prerequisite checks, or certificates, or enter information you know is false;",
        "sign in with another student's or faculty member's account;",
        "look at, copy, or change records you have no work reason to see;",
        "upload files that contain malware or that are not yours to share;",
        "write offensive, threatening, or defamatory words in requests, appeals, or evaluations.",
      ],
      after: [
        "Personal data you see in CBPUPSIS is protected by the Data Privacy Act of 2012. Use it only for the task at hand and never pass it on.",
      ],
    },
    {
      id: "misuse",
      heading: "What happens on misuse",
      paragraphs: ["PUP may suspend an account while it looks into misuse. Misuse can lead to:"],
      items: [
        "University disciplinary action under the PUP Student Handbook 2019 or the rules for university personnel, which can include cancelling enrolled classes, losing eligibility for Latin honors, suspension, or expulsion.",
        "Criminal charges for breaking into or attacking the system, under the Cybercrime Prevention Act of 2012 (RA 10175), which carries prison terms and fines.",
        "Charges for falsifying official grades or certificates under the Revised Penal Code, and liability under the Data Privacy Act of 2012 for misusing personal data.",
      ],
    },
    {
      id: "official-records",
      heading: "Official records",
      paragraphs: [
        "Records in CBPUPSIS, such as enrollment, grades, academic standing, assessments, and certificates, are official records of the Polytechnic University of the Philippines under the PUP Student Handbook 2019. They are changed only through the University's own processes, such as the grade correction process.",
        "A printed certificate can be checked against the system with the verification link printed on it.",
      ],
    },
    {
      id: "availability",
      heading: "System availability and maintenance",
      paragraphs: [
        "PUP works to keep CBPUPSIS available, especially during enrollment, but does not promise it will never be down. When PUP plans maintenance that takes the portals offline, it announces it ahead of time where it can.",
        "PUP is not responsible for a failed transaction caused by your own internet connection, a power outage, or your device. If something fails on your side, try again, and check your balance or enrollment before paying or enrolling a second time.",
      ],
    },
    {
      id: "ownership-and-law",
      heading: "Ownership and governing law",
      paragraphs: [
        "CBPUPSIS, its source code, design, and the University's name and seal belong to PUP. Do not copy, decompile, or reuse them without PUP's permission.",
        "These terms are governed by the laws of the Republic of the Philippines. Any dispute is settled in the proper courts of Manila.",
      ],
    },
    {
      id: "support",
      heading: "Support and help",
      paragraphs: ["Need help with CBPUPSIS? Contact:"],
      items: [
        `Technical support and account problems (PUP ICTO): ${ICTO_EMAIL}`,
        `Office of the University Registrar: ${REGISTRAR_CONTACT}`,
      ],
    },
    {
      id: "changes",
      heading: "Changes to these terms",
      paragraphs: [
        "PUP may update these terms. The new version is posted here with a new date at the top, and applies from your next sign-in.",
      ],
    },
  ],
};
