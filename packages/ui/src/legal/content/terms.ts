import type { LegalDocument } from "./types";

// PLACEHOLDER TEXT. The BA (Angelica) replaces these words with the approved Terms of Use and sets
// `draft` to false. It covers who may use each portal, one account per person, acceptable use,
// what happens on misuse, that the records are official PUP records under the Student Handbook
// 2019, and the "last updated" date.

export const termsOfUse: LegalDocument = {
  title: "Terms of Use",
  lastUpdated: "2026-12-17",
  draft: true,
  intro: [
    "These terms apply to everyone who signs in to the Cloud-Based PUP Student Information System (CBPUPSIS). By signing in, you agree to them and to the Privacy Notice.",
  ],
  sections: [
    {
      id: "who-may-use",
      heading: "Who may use each portal",
      paragraphs: ["Each portal is only for the people PUP gave an account to:"],
      items: [
        "Student Portal: students admitted to or enrolled at the Polytechnic University of the Philippines.",
        "Faculty Portal: PUP faculty members with classes assigned to them.",
        "Admin Portal: PUP officials and staff, such as Chairpersons, Deans, the University Registrar, and the Finance office, for the work their office does.",
        "Superadmin Portal: the system administrators PUP names to run CBPUPSIS.",
      ],
    },
    {
      id: "one-account",
      heading: "One account per person",
      paragraphs: [
        "Your account is yours alone. Do not share your password or two-step sign-in codes, and do not let anyone else sign in as you. You are responsible for what is done with your account.",
        "Sign out when you finish, especially on a shared computer. If you think someone else has used your account, change your password and tell PUP ICTO right away.",
      ],
    },
    {
      id: "acceptable-use",
      heading: "Acceptable use",
      paragraphs: ["Use CBPUPSIS only for your own studies or your official work. Do not:"],
      items: [
        "look at, copy, or change records you have no work reason to see;",
        "try to get around sign-in, permissions, or any other security control;",
        "use scripts or tools that read the portals in bulk or slow them down for others;",
        "upload files that contain malware or that are not yours to share;",
        "enter information you know is false.",
      ],
      after: [
        "Personal data you see in CBPUPSIS is protected by the Data Privacy Act of 2012. Use it only for the task at hand and never pass it on.",
      ],
    },
    {
      id: "misuse",
      heading: "What happens on misuse",
      paragraphs: [
        "PUP may suspend an account while it looks into misuse. Misuse can lead to disciplinary action under the PUP Student Handbook 2019 or the rules for university personnel, and to liability under the Data Privacy Act of 2012 and the Cybercrime Prevention Act of 2012.",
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
      id: "changes",
      heading: "Changes to these terms",
      paragraphs: [
        "PUP may update these terms. The new version is posted here with a new date at the top, and applies from your next sign-in.",
      ],
    },
  ],
};
