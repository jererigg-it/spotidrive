// Runs before every request (Next 16's name for middleware). Only callers that
// send the shared secret get through, so other devices on the network can't use
// Jerry's Spotify login or create Google trips.
//
// There's no `matcher` on purpose: everything is blocked unless it's listed
// below, so a new route is protected without anyone having to remember it.
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const HEADER = "x-app-secret";

// Opened in the PC's browser, which can't add a custom header. Neither returns
// any Spotify data; the callback is guarded by its own `state` check.
const OPEN_PATHS = new Set(["/", "/favicon.ico", "/spotify/api/login", "/spotify/api/callback"]);

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (OPEN_PATHS.has(path) || path.startsWith("/_next/")) return NextResponse.next();

  const expected = process.env.APP_SECRET;
  if (!expected) {
    // Fail closed: a missing setting must not leave the backend open.
    console.error("[proxy] APP_SECRET is not set in Apps/Web/.env.local");
    return NextResponse.json({ error: "Server is missing APP_SECRET" }, { status: 500 });
  }

  if (!sameSecret(request.headers.get(HEADER) ?? "", expected)) {
    // 403, not 401: the app reads 401 as "not logged in to Spotify".
    return NextResponse.json({ error: "Missing or wrong app secret" }, { status: 403 });
  }
  return NextResponse.next();
}

/**
 * `===` stops at the first different character, so its timing hints at how much
 * was right. timingSafeEqual doesn't, but it needs equal lengths: hash first.
 */
function sameSecret(given: string, expected: string): boolean {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(given), hash(expected));
}
