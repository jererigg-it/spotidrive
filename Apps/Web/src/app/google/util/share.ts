// Pure parsing of text shared to the app from Google Maps or Waze
// (no imports, so it can be unit-tested with `node --test`).
//
// Typical shares (Android ACTION_SEND, EXTRA_TEXT):
//   Google Maps place:  "Calgary Tower\n101 9 Ave SW, Calgary, AB T2P 1J9\nhttps://maps.app.goo.gl/AbC123"
//   Google Maps pin:    "https://maps.app.goo.gl/AbC123"  (short link only)
//   Waze:               "Meet me at ... https://waze.com/ul?ll=51.04,-114.06&navigate=yes"
// Exact formats vary by app version and language, so every branch is a fallback.

export type ShareParse = {
  /** Destination usable in the launch URL right away, or null. */
  destination: string | null;
  /** A short link that must be resolved (followed) to find the place. */
  shortLink: string | null;
  /** Where the destination came from, for debugging. */
  source: "coordinates" | "text" | "query" | null;
};

const URL_RE = /https?:\/\/[^\s<>"]+/gi;
const SHORT_LINK_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.co"]);

/** "51.0447,-114.0719" if both look like valid coordinates, else null. */
export function formatLatLng(lat: number, lng: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return `${round(lat)},${round(lng)}`;
}

function round(n: number) {
  return Number(n.toFixed(6)).toString();
}

function latLngFromPair(s: string | null | undefined): string | null {
  if (!s) return null;
  const m = s.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  return m ? formatLatLng(Number(m[1]), Number(m[2])) : null;
}

/**
 * Pulls a destination out of a full Google Maps or Waze URL.
 * Prefers the place's own pin (!3d…!4d…) over the map viewport (@lat,lng).
 */
export function destinationFromUrl(raw: string): { destination: string; source: ShareParse["source"] } | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();

  if (host === "waze.com" || host.endsWith(".waze.com")) {
    const ll = latLngFromPair(url.searchParams.get("ll") ?? url.searchParams.get("latlng"));
    if (ll) return { destination: ll, source: "coordinates" };
    const q = url.searchParams.get("q");
    return q?.trim() ? { destination: q.trim(), source: "query" } : null;
  }

  const isGoogle = isGoogleHost(host);
  if (!isGoogle) return null;

  if (url.pathname.startsWith("/maps/dir/") && url.pathname !== "/maps/dir/") return endOfRoute(url.pathname);

  const href = decodeURIComponent(url.href);
  const pin = href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin) {
    const d = formatLatLng(Number(pin[1]), Number(pin[2]));
    if (d) return { destination: d, source: "coordinates" };
  }
  for (const key of ["destination", "daddr", "q", "query", "ll"]) {
    const v = url.searchParams.get(key)?.trim();
    if (!v) continue;
    return { destination: latLngFromPair(v) ?? v, source: latLngFromPair(v) ? "coordinates" : "query" };
  }
  const at = url.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (at) {
    const d = formatLatLng(Number(at[1]), Number(at[2]));
    if (d) return { destination: d, source: "coordinates" };
  }
  // /maps/place/<Name+Address>/...
  const place = url.pathname.match(/\/maps\/place\/([^/]+)/);
  if (place) {
    const name = decodeURIComponent(place[1].replace(/\+/g, " ")).trim();
    if (name) return { destination: name, source: "query" };
  }
  return null;
}

/**
 * Where shared directions end. The path is /maps/dir/<start>/<stops>/<end>,
 * then maybe @<middle of the map> and data=<details of each, in order>.
 */
function endOfRoute(path: string): { destination: string; source: ShareParse["source"] } | null {
  const parts = path.slice("/maps/dir/".length).split("/");
  const extras = parts.findIndex((part) => part.startsWith("@") || part.startsWith("data="));
  const stops = extras === -1 ? parts : parts.slice(0, extras);
  const name = decodeURIComponent((stops.at(-1) ?? "").replace(/\+/g, " ")).trim();
  if (!name) return null; // no end chosen yet

  const typed = latLngFromPair(name);
  if (typed) return { destination: typed, source: "coordinates" };

  const data = parts.find((part) => part.startsWith("data=")) ?? "";
  const pins = [...data.matchAll(/!3d(-?[\d.]+)!4d(-?[\d.]+)|!1d(-?[\d.]+)!2d(-?[\d.]+)/g)];
  const last = pins.at(-1);
  // Another place after the last pin means that pin belongs to an earlier stop.
  if (last && !/!1[ms]/.test(data.slice(last.index + last[0].length))) {
    const at = formatLatLng(Number(last[1] ?? last[4]), Number(last[2] ?? last[3]));
    if (at) return { destination: at, source: "coordinates" };
  }
  return { destination: name, source: "query" };
}

export function isShortLink(raw: string): boolean {
  try {
    return SHORT_LINK_HOSTS.has(new URL(raw).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Works out a destination from shared text without any network calls.
 * Order: explicit coordinates in a URL > the place name/address text > a
 * query in the URL > (needs resolving) a short link.
 */
export function parseShared(text: string): ShareParse {
  const urls = [...text.matchAll(URL_RE)].map((m) => m[0].replace(/[).,]+$/, ""));
  const fromUrl = urls.map(destinationFromUrl).find(Boolean) ?? null;
  if (fromUrl?.source === "coordinates") {
    return { destination: fromUrl.destination, shortLink: null, source: "coordinates" };
  }

  const words = text
    .replace(URL_RE, " ")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(", ")
    .replace(/\s{2,}/g, " ")
    .trim();
  // A bare lat,lng typed or shared as text.
  const pair = latLngFromPair(words);
  if (pair) return { destination: pair, shortLink: null, source: "coordinates" };
  if (words.length >= 3) return { destination: words, shortLink: null, source: "text" };

  if (fromUrl) return { destination: fromUrl.destination, shortLink: null, source: fromUrl.source };
  const short = urls.find(isShortLink) ?? null;
  return { destination: null, shortLink: short, source: null };
}

/**
 * True for Maps' "Share trip progress" text, which never says where the trip
 * ends. English only: in other languages it's still mistaken for an address.
 */
export function isTripProgress(text: string): boolean {
  return /\btrip progress\b[^\n]*https:\/\/maps\.app\.goo\.gl\//i.test(text);
}

/** Hosts we're willing to follow when resolving a short link (no open redirects / SSRF). */
export function isAllowedRedirectHost(host: string): boolean {
  const h = host.toLowerCase();
  return SHORT_LINK_HOSTS.has(h) || isGoogleHost(h);
}

/**
 * google.<tld> or a subdomain of it, where <tld> is a real country/generic
 * ending (com, ca, co.uk, com.au, …). Anchored so "google.com.evil.example"
 * does NOT match.
 */
export function isGoogleHost(host: string): boolean {
  return /(^|\.)google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host.toLowerCase());
}
