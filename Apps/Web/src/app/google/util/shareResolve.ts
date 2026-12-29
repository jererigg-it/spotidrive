// Resolves text shared from Google Maps / Waze to a destination string.
// Network part: follows a maps.app.goo.gl short link (Google hosts only) and
// parses the final URL with the pure helpers in share.ts.
import { destinationFromUrl, isAllowedRedirectHost, isTripProgress, parseShared } from "./share";

export type ResolvedShare = { destination: string; source: string };

const MAX_HOPS = 5;
const TIMEOUT_MS = 8_000;

export class ShareError extends Error {}

export async function resolveShared(text: string): Promise<ResolvedShare> {
  if (isTripProgress(text)) {
    throw new ShareError(
      "Maps only shared your progress, not where you're going. Share the place instead: open it in Maps and tap Share",
    );
  }
  const parsed = parseShared(text);
  if (parsed.destination) return { destination: parsed.destination, source: parsed.source ?? "text" };
  if (!parsed.shortLink) {
    throw new ShareError("Couldn't find a place or Google Maps / Waze link in the shared text");
  }
  const finalUrl = await followRedirects(parsed.shortLink);
  const d = destinationFromUrl(finalUrl);
  if (!d) throw new ShareError("The shared link didn't lead to a recognisable place");
  return { destination: d.destination, source: `link:${d.source}` };
}

/** Follows redirects by hand so every hop can be checked against the allowlist. */
async function followRedirects(start: string): Promise<string> {
  let current = start;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const url = new URL(current);
    if (url.protocol !== "https:" || !isAllowedRedirectHost(url.hostname)) {
      throw new ShareError(`Refusing to follow link to ${url.hostname}`);
    }
    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14) SpotiDrive" },
    });
    // Body isn't needed; free the connection.
    await res.body?.cancel().catch(() => undefined);
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      current = new URL(next, url).href;
      continue;
    }
    return current;
  }
  throw new ShareError("Too many redirects resolving the shared link");
}
