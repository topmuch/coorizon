import { NextResponse, type NextRequest } from "next/server";

/**
 * COORIZON security middleware.
 *
 * Adds security headers to all responses and applies rate limiting
 * to auth and AI endpoints.
 *
 * Rate limits are split per endpoint class:
 *  - Login attempts (/api/auth/callback/*) are strictly limited: a failed
 *    sign-in costs 3-4 auth requests (csrf + callback + me + check-login),
 *    so a single flat limit made legitimate users hit 429 "Trop de requêtes"
 *    after just a few retries.
 *  - Session-support endpoints (/api/auth/csrf, /api/auth/session,
 *    /api/auth/me, signout…) are hit on every page load by the client
 *    SessionProvider and the NextAuth client: they get a generous limit.
 *  - AI endpoints are expensive: strict limit.
 */

const RATE_LIMIT_WINDOW = 60_000; // 1 minute
const LOGIN_RATE_LIMIT = 12; // 12 credential sign-in attempts / min / IP
const AUTH_RATE_LIMIT = 120; // 120 session-support auth requests / min / IP
const AI_RATE_LIMIT = 15; // 15 AI requests per minute per IP

const ipCounts = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string, limit: number): boolean {
  const now = Date.now();
  const entry = ipCounts.get(key);
  if (!entry || now > entry.resetAt) {
    ipCounts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }
  entry.count++;
  return entry.count > limit;
}

/** Purge expired entries so the in-memory map cannot grow unbounded. */
function cleanupRateLimits(now: number) {
  if (ipCounts.size < 5_000) return;
  for (const [key, entry] of ipCounts) {
    if (now > entry.resetAt) ipCounts.delete(key);
  }
}

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isApi = path.startsWith("/api/");

  // Rate limiting for auth and AI endpoints
  if (path.startsWith("/api/auth/") || path.startsWith("/api/ai/")) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
               req.headers.get("x-real-ip") ||
               "unknown";
    const isLoginAttempt = path.startsWith("/api/auth/callback/");
    const isAi = path.startsWith("/api/ai/");
    const limit = isAi ? AI_RATE_LIMIT : isLoginAttempt ? LOGIN_RATE_LIMIT : AUTH_RATE_LIMIT;
    // Key includes the endpoint class so a burst of session checks can never
    // lock the user out of logging in (and vice versa).
    const key = `${isAi ? "ai" : isLoginAttempt ? "login" : "auth"}:${ip}`;
    cleanupRateLimits(Date.now());
    if (isRateLimited(key, limit)) {
      const message = isLoginAttempt
        ? "Trop de tentatives de connexion. Veuillez patienter une minute avant de réessayer."
        : isAi
          ? "Trop de requêtes IA. Réessayez dans un instant."
          : "Trop de requêtes. Réessayez dans un instant.";
      return NextResponse.json(
        { error: message },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }
  }

  const response = NextResponse.next();

  // API responses must never be cached by the browser: all endpoints are
  // session-scoped and real-time. Without this header some browsers
  // (notably Safari/iOS) heuristically cache GET responses, which makes a
  // freshly-registered admin account display stale data (deleted entries
  // still visible, new entries missing).
  // Applied to API routes only: static assets (/_next/static) keep their
  // immutable caching and HTML pages are handled by Next.js itself.
  if (isApi) {
    response.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
  }

  // Security headers
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains; preload"
  );

  return response;
}

export const config = {
  // Apply the security headers to every route (pages included, for
  // clickjacking/XSS protection) — static assets are served by Next.js
  // with their own headers and are not matched here.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
