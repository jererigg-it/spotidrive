import { NextResponse } from "next/server";

/**
 * Every way a Spotify route can fail (or have nothing to say).
 * Routes name the problem; this file decides the status code and body,
 * so every error from /spotify/api/* has the same shape:
 *   { error: "human-readable message", code: "not_logged_in" | ... }
 */
export type Problem =
  | "not_logged_in" // no access token and no usable refresh token -> app should send user to login
  | "bad_input" // missing/invalid query params -> a bug in the caller
  | "not_found" // Spotify says it doesn't exist (or isn't available to this app, e.g. Spotify-made playlists)
  | "spotify_failed" // Spotify returned an error -> retry later or show a message
  | "nothing_playing"; // not an error: Spotify has nothing to report (204, no body)

const DEFAULTS: Record<Problem, { status: number; message: string }> = {
  not_logged_in: { status: 401, message: "Not logged in to Spotify" },
  bad_input: { status: 400, message: "Missing or invalid parameters" },
  not_found: { status: 404, message: "Not available" },
  spotify_failed: { status: 502, message: "Spotify request failed" },
  nothing_playing: { status: 204, message: "" },
};

/** Build the response for a named problem. `message` overrides the default text. */
export function problem(kind: Problem, message?: string, status?: number) {
  const fallback = DEFAULTS[kind];
  const code = status ?? fallback.status;

  // 204 must not have a body.
  if (code === 204) {
    return new NextResponse(null, { status: 204 });
  }

  return NextResponse.json(
    { error: message ?? fallback.message, code: kind },
    { status: code },
  );
}

/**
 * Turn a failed Spotify response (`!res.ok`) into our error.
 * - Spotify 401 (token expired/revoked) -> our 401, so the app re-logs in.
 * - Spotify 404 (doesn't exist / not available to us) -> our 404.
 * - Spotify 429 (rate limited)          -> passed through as 429.
 * - anything else                       -> 502 "Spotify request failed".
 * Spotify's own message is included when it sends one.
 */
export async function fromSpotify(res: Response) {
  let detail: string | undefined;
  try {
    const body = await res.json();
    // Web API errors: { error: { status, message } }; accounts errors: { error, error_description }
    const d = body?.error?.message ?? body?.error_description ?? body?.error;
    detail = typeof d === "string" ? d : undefined;
  } catch {
    // Empty or non-JSON body: fall back to the default message.
  }

  if (res.status === 401) {
    return problem("not_logged_in", detail ?? "Spotify token was rejected");
  }
  if (res.status === 404) {
    // Spotify's own text ("Resource not found") is misleading for things that
    // exist but aren't available to this app, so use our wording instead.
    return problem("not_found");
  }
  const status = res.status === 429 ? 429 : 502;
  return problem(
    "spotify_failed",
    detail ? `Spotify ${res.status}: ${detail}` : undefined,
    status,
  );
}
