import { Outlet } from "@tanstack/react-router";

import { AccountContext, useAccount, type AccountConfig } from "../context";
import { IdleWarning } from "../session/IdleWarning";
import { SessionWatcher } from "../session/SessionWatcher";
import { useIdleTimeout } from "../session/useIdleTimeout";
import { useSearchEngineTags } from "./useSearchEngineTags";

/**
 * The root of every page: the portal's account config for the screens below, session
 * redirects, the idle warning over an inert page, and the search engine tags.
 */
export function AppFrame({ config }: { config: AccountConfig }) {
  return (
    <AccountContext value={config}>
      <Frame />
    </AccountContext>
  );
}

function Frame() {
  const { session } = useAccount();
  const { endsAt, stay, signOut, returnFocus } = useIdleTimeout();
  useSearchEngineTags();
  const warning = endsAt !== null;
  return (
    <>
      <SessionWatcher />
      <div className="app-frame" inert={warning || undefined}>
        <Outlet />
      </div>
      {warning && (
        <IdleWarning
          endsAt={endsAt}
          timeoutMs={session.idleTimeoutMs()}
          staying={stay.isPending}
          stayError={stay.error}
          signingOut={signOut.isPending}
          returnFocus={returnFocus}
          onStay={() => stay.mutate()}
          onSignOut={() => signOut.mutate()}
        />
      )}
    </>
  );
}
