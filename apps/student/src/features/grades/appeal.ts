import type { GradeEntry } from "./gradesTypes";

/**
 * AC-FORM-002.1: a grade can be appealed once it is posted in a known section. The API accepts
 * an appeal on any posted grade of the student's own; it has no filing deadline. An appeal goes
 * to the faculty member and moves to the Department Chair after 14 days without action.
 */
export function isAppealable(grade: GradeEntry): grade is GradeEntry & { sectionId: string } {
  return !!grade.sectionId && !!grade.finalGrade && !!grade.datePosted;
}

/** The grade appeal form's search: the section, plus the course and mark it shows. */
export function appealSearch(grade: GradeEntry & { sectionId: string }) {
  return {
    sectionId: grade.sectionId,
    course: `${grade.courseCode} ${grade.courseTitle}`,
    mark: grade.finalGrade ?? "",
  };
}

/** The id of a term's grades section, which the summary card links to. */
export function termSectionId(termId: string): string {
  return `term-${termId}-grades`;
}
