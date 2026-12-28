// Runs before every request (Next 16's name for middleware). Only phones that
// have joined with an invite code get through, so strangers who find the
// server can't use anyone's Spotify login or create Google trips.
//
// There's no `matcher` on purpose: everything is blocked unless it's listed
// below, so a new route is protected without anyone having to remember it.
// Routes find out *which* user is asking from withUser().
import { NextResponse, type NextRequest } from "next/server";
import { userByKey } from "@/app/account/util/accounts";
import { keyFrom, notSignedIn } from "@/app/account/util/withUser";

// Joining is how a phone gets its key; it limits wrong guesses itself.
const OPEN_PATHS = new Set(["/", "/favicon.ico", "/account/api/join"]);

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (OPEN_PATHS.has(path) || path.startsWith("/_next/")) return NextResponse.next();
  return userByKey(keyFrom(request)) ? NextResponse.next() : notSignedIn();
}
