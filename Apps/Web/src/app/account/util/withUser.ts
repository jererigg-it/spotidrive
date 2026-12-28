// Wraps a route so it only runs for a signed-in phone and is told whose it is:
//   export const GET = withUser(async (user, request) => ...)
// proxy.ts also turns strangers away, but the route can't run without a user.
import { connection, NextResponse, type NextRequest } from "next/server";
import { userByKey, type User } from "./accounts";

/** The phone's personal key, from "Authorization: Bearer <key>". */
export function keyFrom(request: Request): string {
  return /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
}

/** 403, not 401: the app reads 401 as "Spotify isn't connected". */
export function notSignedIn() {
  return NextResponse.json(
    { error: "This phone isn't signed in. Ask for a new invite code.", code: "not_signed_in" },
    { status: 403 },
  );
}

export function withUser<Context>(
  handler: (user: User, request: NextRequest, context: Context) => Promise<Response>,
) {
  return async (request: NextRequest, context: Context): Promise<Response> => {
    await connection(); // always answer live, never from a pre-built page
    const user = userByKey(keyFrom(request));
    return user ? handler(user, request, context) : notSignedIn();
  };
}
