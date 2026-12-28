"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth, useClerk } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";

type SetActiveParams = Parameters<ReturnType<typeof useClerk>["setActive"]>[0];
type NavigateCallback = NonNullable<SetActiveParams["navigate"]>;

const DASHBOARD_URL = "/dashboard";

/**
 * Takes signed-in users from the auth pages to the dashboard.
 *
 * This is a full page load on purpose: router.push() competes with the
 * router.refresh() Clerk triggers after activating a session, which can leave
 * the user on the auth page although they are signed in.
 */
export function useDashboardRedirect(onError: (message: string) => void) {
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const startedRef = useRef(false);
  const [navigating, setNavigating] = useState(false);

  const goToDashboard = useCallback((url: string = DASHBOARD_URL) => {
    if (startedRef.current) return;
    startedRef.current = true;
    window.location.replace(url);
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) goToDashboard();
  }, [isLoaded, isSignedIn, goToDashboard]);

  /** Pass as `navigate` to finalize() / setActive(). */
  const navigate: NavigateCallback = ({ session, decorateUrl }) => {
    if (session.currentTask) {
      onError(
        "Your account has a pending task in Clerk. Please contact an administrator.",
      );
      return;
    }
    setNavigating(true);
    goToDashboard(decorateUrl(DASHBOARD_URL));
  };

  /**
   * Clerk rejects sign-in calls with "You're already signed in" when a session
   * exists. Activates that session instead of showing the error. Returns false
   * if the error has a different cause.
   */
  async function resumeExistingSession(error: unknown): Promise<boolean> {
    const sessionExists =
      isClerkAPIResponseError(error) &&
      error.errors.some((e) => e.code === "session_exists");
    const session = clerk.client?.signedInSessions[0];
    if (!sessionExists || !session) return false;

    await clerk.setActive({ session: session.id, navigate });
    return true;
  }

  return {
    navigate,
    resumeExistingSession,
    isRedirecting: navigating || isSignedIn === true,
  };
}
