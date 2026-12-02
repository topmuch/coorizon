"use client";

import * as React from "react";

export interface SessionUser {
  id: string;
  email: string;
  role: string;
  status: string;
  firstName?: string | null;
  lastName?: string | null;
}

interface SessionContextValue {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = React.createContext<SessionContextValue | null>(null);

/**
 * Client-side session provider.
 *
 * Polls /api/auth/me on mount to hydrate the current user. Exposes a
 * `refresh()` to re-fetch after login, and a `signOut()` that clears the
 * NextAuth session and local state.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  const refresh = React.useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (!res.ok) {
        setUser(null);
        return;
      }
      const data = await res.json();
      setUser(data.user ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const signOut = React.useCallback(async () => {
    try {
      // NextAuth v4 requires a valid CSRF token (double-submit pattern):
      // POSTing a placeholder value fails the CSRF check, the response is a
      // 302 redirect WITHOUT any Set-Cookie clearing, and the session cookie
      // silently survives. The UI then shows "déconnecté" while /api/auth/me
      // still returns the user — the user can never truly sign out.
      // Always fetch the real token from /api/auth/csrf first.
      const csrfRes = await fetch("/api/auth/csrf", { credentials: "include" });
      if (csrfRes.ok) {
        const { csrfToken } = (await csrfRes.json()) as { csrfToken?: string };
        await fetch("/api/auth/signout", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ csrfToken: csrfToken ?? "" }).toString(),
          credentials: "include",
        });
      }
    } catch {
      // best-effort
    }
    setUser(null);
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const value = React.useMemo(
    () => ({ user, loading, refresh, signOut }),
    [user, loading, refresh, signOut]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
