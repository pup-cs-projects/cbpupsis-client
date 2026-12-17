import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { NewRecordsRequest, RecordsRequest } from "@cbpupsis/shared/forms/records-requests";

import { recordsRequestsApi as api, session } from "../../lib/auth";
import { saveBlob } from "../enrollment/useCertificate";

/** The records request calls, through the portal's session. */
export const recordsRequestsDataSource = {
  list: (signal?: AbortSignal) => session.authorized((token) => api.list(token, signal)),
  file: (input: NewRecordsRequest) => session.authorized((token) => api.file(token, input)),
  document: (requestId: string) => session.authorized((token) => api.document(token, requestId)),
};

export const recordsRequestKeys = {
  all: ["records-requests"] as const,
  list: () => [...recordsRequestKeys.all, "list"] as const,
};

// Each call goes through recordsRequestsDataSource's property at call time, so a test can stand in.

/** GET /student/records-requests: the student's own requests. */
export function useRecordsRequests() {
  return useQuery({
    queryKey: recordsRequestKeys.list(),
    queryFn: ({ signal }) => recordsRequestsDataSource.list(signal),
  });
}

/** POST /student/records-requests, then the list reloads to show the new request's state. */
export function useFileRecordsRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewRecordsRequest) => recordsRequestsDataSource.file(input),
    onSuccess: () => client.invalidateQueries({ queryKey: recordsRequestKeys.list() }),
  });
}

/** Saves the issued PDF (AC-FORM-005.3), with its busy state for the button. */
export function useDownloadRecord(request: RecordsRequest) {
  return useMutation({
    mutationFn: async () => {
      const blob = await recordsRequestsDataSource.document(request.requestId);
      saveBlob(
        blob,
        request.type === "TRANSCRIPT" ? "official-transcript.pdf" : "honorable-dismissal.pdf",
      );
    },
  });
}
