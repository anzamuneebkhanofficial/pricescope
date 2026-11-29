"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "./auth-client";

// 24-hour session duration in milliseconds
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const SESSION_START_KEY = "pricescope_session_start";

/**
 * Custom auth guard hook.
 * - Verifies Better Auth session on mount.
 * - Enforces 24-hour absolute session timeout with auto-logout.
 * - Redirects unauthenticated users to /login.
 * @param {Object} options
 * @param {boolean} options.requireAuth - If true, redirects unauthenticated users to /login
 * @param {boolean} options.redirectIfAuth - If true, redirects already authenticated users to /dashboard
 */
export function useAuthGuard({ requireAuth = false, redirectIfAuth = false } = {}) {
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const signOutAndRedirect = useCallback(async (reason = "session_expired") => {
    try {
      await authClient.signOut();
    } catch (_) { /* ignore signout errors */ }
    if (typeof window !== "undefined") {
      localStorage.removeItem("pricescope_dev_user");
      localStorage.removeItem(SESSION_START_KEY);
    }
    router.replace(`/login?reason=${reason}`);
  }, [router]);

  useEffect(() => {
    let isMounted = true;
    let timeoutId = null;

    async function checkSession() {
      try {
        const { data } = await authClient.getSession();
        if (!isMounted) return;

        setSession(data);

        if (requireAuth && !data?.user) {
          router.replace("/login");
          return;
        }

        if (redirectIfAuth && data?.user) {
          router.replace("/dashboard");
          return;
        }

        // ── 24-hour absolute session enforcement ───────────────────────────
        if (data?.user && typeof window !== "undefined") {
          let sessionStart = Number(localStorage.getItem(SESSION_START_KEY));
          if (!sessionStart) {
            sessionStart = Date.now();
            localStorage.setItem(SESSION_START_KEY, String(sessionStart));
          }

          const elapsed = Date.now() - sessionStart;
          const remaining = SESSION_DURATION_MS - elapsed;

          if (remaining <= 0) {
            // Already expired
            await signOutAndRedirect("session_expired");
            return;
          }

          // Set a timer to auto-logout when the 24 hours are up
          timeoutId = setTimeout(() => {
            signOutAndRedirect("session_expired");
          }, remaining);
        }
        // ──────────────────────────────────────────────────────────────────

      } catch (err) {
        console.warn("[AuthGuard] Session check error:", err.message);
        if (requireAuth && isMounted) {
          router.replace("/login");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    checkSession();

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [requireAuth, redirectIfAuth, router, signOutAndRedirect]);

  return { session, user: session?.user || null, loading };
}

/**
 * Records login time so the 24h countdown begins from the moment of login.
 * Call this immediately after a successful sign-in.
 */
export function recordLoginTime() {
  if (typeof window !== "undefined") {
    localStorage.setItem(SESSION_START_KEY, String(Date.now()));
  }
}
