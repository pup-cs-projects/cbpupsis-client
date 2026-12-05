import { ApiError, errorMessage, fieldErrors } from "@cbpupsis/shared/api";
import {
  closedPeriodDates,
  EVALUATION_ERRORS,
  type EvaluationSubmission,
  type StudentEvaluations,
} from "@cbpupsis/shared/evaluations/student";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { formatTimestamp } from "../../lib/datetime";
import { evaluationsApi as api, session } from "../../lib/auth";

// Each call goes through evaluationsApi's property at call time, so a test can stand in for it.
export const evaluationsApi = {
  list(signal?: AbortSignal) {
    return session.authorized((token) => api.list(token, signal));
  },
  submit(submission: EvaluationSubmission) {
    return session.authorized((token) => api.submit(token, submission));
  },
};

export const evaluationKeys = {
  all: ["evaluations"] as const,
};

/** The student's sections for the evaluation period, each Done or To do (AC-FORM-001.1). */
export function useEvaluations() {
  return useQuery({
    queryKey: evaluationKeys.all,
    queryFn: ({ signal }) => evaluationsApi.list(signal),
    retry: false,
  });
}

function markEvaluated(data: StudentEvaluations | undefined, sectionId: string) {
  if (!data) return data;
  return {
    ...data,
    sections: data.sections.map((section) =>
      section.sectionId === sectionId ? { ...section, evaluated: true } : section,
    ),
  };
}

/**
 * Sends one evaluation. On success, or when the API says it was already sent, the section
 * shows as Done without another round trip (AC-FORM-001.2, AC-FORM-001.4).
 */
export function useSubmitEvaluation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (submission: EvaluationSubmission) => evaluationsApi.submit(submission),
    onSuccess: (done) =>
      queryClient.setQueryData<StudentEvaluations>(evaluationKeys.all, (data) =>
        markEvaluated(data, done.sectionId),
      ),
    onError: (error, submission) => {
      if (error instanceof ApiError && error.code === EVALUATION_ERRORS.alreadySubmitted) {
        queryClient.setQueryData<StudentEvaluations>(evaluationKeys.all, (data) =>
          markEvaluated(data, submission.sectionId),
        );
      }
    },
  });
}

/** "from November 1, 2026 • 8:00 AM to December 15, 2026 • 11:59 PM", in Manila time. */
export function periodRange(opensAt: string | null, closesAt: string | null): string | null {
  if (opensAt && closesAt) {
    return `from ${formatTimestamp(opensAt)} to ${formatTimestamp(closesAt)}`;
  }
  if (opensAt) return `from ${formatTimestamp(opensAt)}`;
  if (closesAt) return `until ${formatTimestamp(closesAt)}`;
  return null;
}

/** What to tell the student for a refused or failed submission, by the API's `code`. */
export function submitErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === EVALUATION_ERRORS.alreadySubmitted) {
      return "You already evaluated this class.";
    }
    if (error.code === EVALUATION_ERRORS.notEnrolled || error.status === 404) {
      return "This class is not in your enrollment.";
    }
    if (error.code === EVALUATION_ERRORS.periodClosed) {
      const { opensAt, closesAt } = closedPeriodDates(error);
      const range = periodRange(opensAt, closesAt);
      return range
        ? `The evaluation period is closed. Evaluations are accepted ${range}.`
        : "The evaluation period is closed. No evaluation period is set for this term.";
    }
    if (error.status === 422) {
      const reasons = Object.values(fieldErrors(error));
      return reasons.length
        ? `Check your answers: ${reasons.join(" ")}`
        : "Check your answers, then send the evaluation again.";
    }
  }
  return errorMessage(error);
}
