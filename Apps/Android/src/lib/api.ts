// Thin fetch wrapper for the Spotidrive backend (Apps/Web).
// Every call resolves to an ApiResult instead of throwing, so the test screens
// can show the raw status, timing and body for whatever came back.

export type ApiResult<T = unknown> = {
  ok: boolean;
  status: number; // 0 = network error / timeout (no HTTP response)
  ms: number;
  body: T | string | null;
  error?: string;
};

const TIMEOUT_MS = 15_000;

// Proves to the backend that the call comes from this app (see Apps/Web/src/proxy.ts).
const APP_SECRET = process.env.EXPO_PUBLIC_APP_SECRET ?? "";

export async function request<T = unknown>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
): Promise<ApiResult<T>> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(joinUrl(baseUrl, path), {
      ...init,
      headers: {
        Accept: "application/json",
        "x-app-secret": APP_SECRET,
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

// ---- Google (Navigation Connect) ----------------------------------------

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
  baseline: EtaSnapshot | null;
  latest: EtaSnapshot | null;
  history: EtaSnapshot[];
};

export type Budget = {
  tripId: string;
  state: string;
  remainingSeconds?: number;
  reportedRemainingSeconds?: number;
  observedAt?: string;
  etaAt?: string;
  baselineSeconds?: number | null;
  error?: string;
};

export const google = {
  createTrip: (base: string, destination: string) =>
    request<CreateTripResponse>(base, "/google/api/trip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ destination }),
    }),
  /** Text shared from Google Maps / Waze; the backend works out the destination. */
  createTripFromShare: (base: string, shared: string) =>
    request<CreateTripResponse>(base, "/google/api/trip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shared }),
    }),
  getTrip: (base: string, id = "latest") =>
    request<TripView>(base, `/google/api/trip/${encodeURIComponent(id)}`),
  getBudget: (base: string, id = "latest") =>
    request<Budget>(base, `/google/api/trip/${encodeURIComponent(id)}/budget`),
};

// ---- Spotify --------------------------------------------------------------

export type SearchHit = {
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
    request<SearchHit[]>(
      base,
      "/spotify/api/search?" + new URLSearchParams({ track, artist }).toString(),
    ),
  queue: (base: string, uri: string) =>
    request(base, "/spotify/api/queue?" + new URLSearchParams({ track: uri }).toString(), {
      method: "POST",
    }),
  playlists: (base: string, q = "") =>
    request<PlaylistSummary[]>(
      base,
      "/spotify/api/playlists" + (q ? "?" + new URLSearchParams({ q }).toString() : ""),
    ),
  /** Tracks of one playlist (same shape as search hits). */
  playlistTracks: (base: string, id: string) =>
    request<SearchHit[]>(base, `/spotify/api/playlists/${encodeURIComponent(id)}`),
  /** Deletes the Spotify cookies on the backend. */
  logout: (base: string) => request(base, "/spotify/api/logout", { method: "POST" }),
};

// ---- Drive music (the DJ on the PC) ---------------------------------------

export type DriveEnding = "pause" | "continue" | "arrive" | "arrive-quick";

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
  /** What happens after the last song. */
  ending: DriveEnding;
  /** The rest is missing if it hasn't run since the server started. */
  playlist?: string;
  note?: string;
  next?: string | null;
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
  setEnding: (base: string, ending: DriveEnding) =>
    request<DriveMusicStatus>(base, "/drive/api/music", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ending }),
    }),
  stopMusic: (base: string) =>
    request<DriveMusicStatus>(base, "/drive/api/music", { method: "DELETE" }),
};

/** The backend's own message for a failed call, or the best we can say. */
export function errorText(res: ApiResult): string {
  if (res.status === 0) {
    return "Can't reach the server. Check that Tailscale and the backend are on.";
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

export function formatSeconds(s: number | undefined | null) {
  if (s == null) return "–";
  const sign = s < 0 ? "-" : "";
  const abs = Math.abs(Math.round(s));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const sec = abs % 60;
  return h > 0 ? `${sign}${h}h ${m}m` : `${sign}${m}m ${sec}s`;
}
