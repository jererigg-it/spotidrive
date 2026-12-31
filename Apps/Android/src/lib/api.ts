// Thin fetch wrapper for the Spotidrive backend (Apps/Web).
// Every call resolves to an ApiResult instead of throwing, so the screens can
// say what went wrong.

export type ApiResult<T = unknown> = {
  ok: boolean;
  status: number; // 0 = network error / timeout (no HTTP response)
  ms: number;
  body: T | string | null;
  error?: string;
};

const TIMEOUT_MS = 15_000;

// This phone's personal key, sent with every request so the server knows who's
// asking. settings.tsx keeps it in secure storage and sets it here.
let phoneKey: string | null = null;
let home = ""; // the server that issued it
let signedOut: (() => void) | null = null;

export function setPhoneKey(key: string | null, baseUrl = "") {
  phoneKey = key;
  home = baseUrl;
}

/** Calls `listener` when this phone's own server no longer knows its key. */
export function onSignedOut(listener: () => void) {
  signedOut = listener;
  return () => {
    signedOut = null;
  };
}

export async function request<T = unknown>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
): Promise<ApiResult<T>> {
  const started = Date.now();
  const key = phoneKey;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(joinUrl(baseUrl, path), {
      ...init,
      headers: {
        Accept: "application/json",
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let body: T | string | null = null;
    if (text) {
      try {
        body = JSON.parse(text) as T;
      } catch {
        body = text;
      }
    }
    // Only our own server can end the session, and not with a late answer about an old key.
    const code = (body as { code?: string } | null)?.code;
    const ours = key !== null && key === phoneKey && baseUrl === home;
    if (ours && res.status === 403 && code === "not_signed_in") signedOut?.();
    return { ok: res.ok, status: res.status, ms: Date.now() - started, body };
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return {
      ok: false,
      status: 0,
      ms: Date.now() - started,
      body: null,
      error: aborted ? `Timed out after ${TIMEOUT_MS / 1000}s` : String(e),
    };
  } finally {
    clearTimeout(timer);
  }
}

function joinUrl(base: string, path: string) {
  return base.replace(/\/+$/, "") + "/" + path.replace(/^\/+/, "");
}

// ---- Account ---------------------------------------------------------------

export const account = {
  /** Swaps an invite code for this phone's key. */
  join: (base: string, code: string) =>
    request<{ key: string; name: string }>(base, "/account/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }),
  me: (base: string) => request<{ name: string; spotify: boolean }>(base, "/account/api/me"),
  signOut: (base: string) => request(base, "/account/api/me", { method: "DELETE" }),
  /** The server knows who's writing from the phone's key. */
  sendFeedback: (base: string, feedback: { message: string; appVersion?: string; phone?: string }) =>
    request(base, "/account/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(feedback),
    }),
};

// ---- Trips ----------------------------------------------------------------

/** Google Maps reports on driving; the rest are followed by location. */
export type TravelMode = "drive" | "walk" | "bicycle" | "transit";

/** Where the phone is. Accuracy in metres, speed in metres a second. */
export type Fix = { lat: number; lng: number; accuracy: number | null; speed: number | null };

export type NewTrip = {
  mode: TravelMode;
  /** Where they're setting off from: needed for everything but driving. */
  from?: Fix;
  /** An address or lat,lng… */
  destination?: string;
  /** …or text shared from Google Maps / Waze; the backend works out the destination. */
  shared?: string;
};

export type CreateTripResponse = {
  tripId: string;
  launchUrl: string;
  tokenExpiresAt: string | null;
  destination?: { destination?: string; placeId?: string };
  /** How a shared text was turned into a destination (null if not shared). */
  resolvedFrom?: string | null;
};

export type EtaSnapshot = {
  observedAt: string;
  remainingSeconds: number;
  etaAt: string;
  [key: string]: unknown;
};

export type TripView = {
  tripId: string;
  createdAt: string;
  destination: { destination?: string; placeId?: string };
  state: string;
  mode: TravelMode;
  baseline: EtaSnapshot | null;
  latest: EtaSnapshot | null;
  history: EtaSnapshot[];
  /** Time left right now, or null before the first estimate. */
  remainingSeconds: number | null;
};

export const google = {
  createTrip: (base: string, trip: NewTrip) =>
    request<CreateTripResponse>(base, "/google/api/trip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(trip),
    }),
  sendLocation: (base: string, id: string, fix: Fix) =>
    request<{ state: string }>(base, `/google/api/trip/${encodeURIComponent(id)}/location`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fix),
    }),
  /** Not for driving, which ends in Google Maps. */
  endTrip: (base: string, id: string) =>
    request(base, `/google/api/trip/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getTrip: (base: string, id = "latest") =>
    request<TripView>(base, `/google/api/trip/${encodeURIComponent(id)}`),
};

// ---- Spotify --------------------------------------------------------------

export type Track = {
  name: string;
  uri: string;
  album: string;
  img: string | null;
  artist: string;
  duration_ms: number;
};

export type PlaylistSummary = {
  id: string;
  name: string;
  tracks: number;
  image: string | null;
};

/**
 * The fields we use from /spotify/api/playing, which passes on Spotify's
 * "Get Currently Playing Track" object. `item` is null during ads and is an
 * episode (no album/artists) for podcasts.
 */
export type NowPlaying = {
  is_playing: boolean;
  progress_ms: number | null;
  item: {
    type: "track" | "episode";
    name: string;
    uri: string;
    duration_ms: number;
    artists?: { name: string }[];
    album?: { name: string; images: { url: string }[] };
  } | null;
};

export const spotify = {
  /** 200 with NowPlaying, or 204 (no body) when nothing is playing. */
  playing: (base: string) => request<NowPlaying>(base, "/spotify/api/playing"),
  search: (base: string, track: string, artist: string) =>
    request<Track[]>(base, "/spotify/api/search?" + new URLSearchParams({ track, artist }).toString()),
  /** Adds a song to Spotify's queue. The name and length help the DJ recognise it. */
  queue: (base: string, { uri, name, duration_ms }: Track) =>
    request(base, "/spotify/api/queue?" + new URLSearchParams({ track: uri }).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, duration_ms }),
    }),
  playlists: (base: string, q = "") =>
    request<PlaylistSummary[]>(
      base,
      "/spotify/api/playlists" + (q ? "?" + new URLSearchParams({ q }).toString() : ""),
    ),
  playlistTracks: (base: string, id: string) =>
    request<Track[]>(base, `/spotify/api/playlists/${encodeURIComponent(id)}`),
  /** The Spotify page to open to connect an account. */
  startLogin: (base: string) =>
    request<{ url: string }>(base, "/spotify/api/login", { method: "POST" }),
  /** Passes on what Spotify sent back; the server fetches the tokens itself. */
  finishLogin: (base: string, code: string, state: string) =>
    request(base, "/spotify/api/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, state }),
    }),
  /** Deletes this user's Spotify login on the server. */
  logout: (base: string) => request(base, "/spotify/api/logout", { method: "POST" }),
};

// ---- Drive music (the DJ on the server) ---------------------------------------

/** On arrival: let the song finish and stop, or let Spotify carry on. */
export type DriveEnding = "arrive" | "continue";

/** How a playlist is used: see the drive-music screen. */
export type DriveMode = "shuffle" | "order" | "pick";

export type DriveMusicChoice = {
  playlistId: string;
  name: string;
  mode: DriveMode;
  /** In order: the song to start from. All songs are given as Spotify uris. */
  start?: string | null;
  picks?: string[];
  /** Kept for the end of the drive. */
  favourites: string[];
};

export type DriveMusicStatus = {
  active: boolean;
  /** What happens on arrival. */
  ending: DriveEnding;
  /** The rest is missing if it hasn't run since the server started. */
  playlist?: string;
  note?: string;
  next?: string | null;
  /** For the picture of the trip. Missing from servers older than 29 Dec 2026. */
  nextMs?: number | null;
  favouritesLeft?: { name: string; ms: number }[];
  songsQueued?: number;
  favourites?: number;
  lastError?: string | null;
  /** How well the music fitted, once the drive is over. */
  result?: string | null;
};

export const drive = {
  musicStatus: (base: string) => request<DriveMusicStatus>(base, "/drive/api/music"),
  /** How much music still fits; roomMs is null until there's an estimate. */
  room: (base: string) =>
    request<{ trip: boolean; roomMs: number | null; overlapMs: number }>(base, "/drive/api/room"),
  startMusic: (base: string, choice: DriveMusicChoice) =>
    request<DriveMusicStatus>(base, "/drive/api/music", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(choice),
    }),
  /** Remembered for next time, unless it's just for this trip. */
  setEnding: (base: string, ending: DriveEnding, justThisTrip = false) =>
    request<DriveMusicStatus>(base, "/drive/api/music", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ending, justThisTrip }),
    }),
  /** Also pauses Spotify. `paused` is false if it wouldn't. */
  stopMusic: (base: string) =>
    request<DriveMusicStatus & { paused?: boolean }>(base, "/drive/api/music", { method: "DELETE" }),
};

/** The backend's own message for a failed call, or the best we can say. */
export function errorText(res: ApiResult): string {
  if (res.status === 0) {
    return "Can't reach the server. Check your internet connection and try again. If that doesn't help, the server may be down for a while.";
  }
  const body = res.body as { error?: string } | string | null;
  if (body && typeof body === "object" && body.error) return body.error;
  return res.error ?? `HTTP ${res.status}`;
}

/** Spotify's page where users remove an app's access to their account. */
export const SPOTIFY_MANAGE_APPS_URL = "https://www.spotify.com/account/apps/";

/** Link back to a Spotify item (required when showing its cover art). */
export function spotifyWebUrl(uri: string) {
  // spotify:track:<id> / spotify:playlist:<id> -> https://open.spotify.com/track/<id>
  const [, type, id] = uri.split(":");
  return `https://open.spotify.com/${type}/${id}`;
}
