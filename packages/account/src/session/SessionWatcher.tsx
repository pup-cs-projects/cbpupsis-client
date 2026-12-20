import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { useAccount } from "../context";

/**
 * When the session ends, for any reason, drop cached data and return to sign-in, saying why
 * when the person did not ask for it (in the API's words, when the API ended it). While the account still holds a temporary password,
 * send it to the password change: the API refuses everything else until then.
 */
export function SessionWatcher() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useAccount();
  useEffect(() => {
    const stopEvents = session.subscribe((event, reason) => {
      if (event === "signed-in") return;
      queryClient.clear();
      void navigate({
        to: "/",
        search:
          event === "expired"
            ? { expired: true }
            : event === "timed-out"
              ? { expired: "idle" }
              : {},
        state:
          event === "expired" && reason
            ? { sessionEndedReason: reason }
            : event === "timed-out"
              ? { idleTimeoutMs: session.idleTimeoutMs() }
              : {},
      });
    });
    const stopChange = session.onPasswordChangeRequired(
      () => void navigate({ to: "/change-password", replace: true }),
    );
    return () => {
      stopEvents();
      stopChange();
    };
  }, [navigate, queryClient, session]);
  return null;
}
