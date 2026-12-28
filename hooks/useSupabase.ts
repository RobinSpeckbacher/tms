import { useAuth } from "@clerk/nextjs";
import { createClient, createAuthClient } from "@/lib/supabase/client";

/**
 * Returns an async getter for a Supabase client carrying the current Clerk
 * session token. Falls back to the anonymous client when there is no token.
 */
export function useSupabase() {
  const { getToken } = useAuth();
  return async () => {
    const token = await getToken();
    if (typeof token === "string" && token.trim().length > 0) {
      return createAuthClient(token);
    }
    return createClient();
  };
}
