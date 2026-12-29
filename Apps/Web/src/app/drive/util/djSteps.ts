// The DJ's timing rules: when to queue, when to wait, when to pause.
// Everything outside (Spotify, Google, the picker) is passed in as `deps`, so
// tests can run a whole drive with fakes. The real ones are wired up in dj.ts.
import type { Plan, Song } from "./songPicker";

/**
 * Choose the next song this long before the current one ends. At 15 s Jerry heard
 * a glitch between songs (28 Dec), perhaps because Spotify had already begun
 * loading its own next song. The drive log's gapMs shows if this helps.
 */
const LEAD_MS = 40_000;
/**
 * Maps can expect to arrive before we do. If our music has less than this left
 * and we're still not there, assume at least this much more driving. Any sooner
 * often leaves a song in Spotify's queue that never gets played.
 */
const LAST_CALL_MS = 15_000;
/** Longest sleep, so skips and new trips are noticed. */
const MAX_WAIT_MS = 30_000;
/** Close to arriving: ask Google directly and check more often. */
const NEARLY_THERE_MS = 120_000;
const NEARLY_THERE_WAIT_MS = 15_000;
/** Pause a touch before the song ends, so the next one isn't heard. */
const PAUSE_EARLY_MS = 500;
/** The same when songs overlap, as the overlap varies by up to a second. */
const PAUSE_EARLY_OVERLAP_MS = 1_500;
/**
 * After arriving in silence, keep looking this long before believing it. On the
 * first real drive Spotify said nothing was playing, then played on for good.
 */
const MAKE_SURE_MS = 120_000;
/** Spotify's crossfade goes up to 12 s. Anything bigger was a skip. */
const MAX_OVERLAP_MS = 13_500;

/** What to do on arrival. The app asks just before the music starts. */
export const ENDINGS = [
  "arrive", // pause once arrived, when the song then playing ends
  "continue", // never pause: Spotify carries on with its own songs
] as const;
export type Ending = (typeof ENDINGS)[number];
export const DEFAULT_ENDING: Ending = "arrive";

export type Playing = {
  isPlaying: boolean;
  /** null for adverts and anything else without a length. */
  song: { uri: string; name?: string; leftMs: number; playedMs: number } | null;
} | null; // null = Spotify has nothing playing

/** null = there's no trip worth following any more. */
export type Drive = {
  arrived: boolean;
  remainingMs: number | null;
  /** When Google says the drive ended (epoch ms), if it has. */
  arrivedAt?: number;
  tripId?: string;
  /** Times from Google's Routes API, which mustn't be stored (so not logged). */
  dontStore?: boolean;
} | null;

/**
 * One line of the drive log. Times and counts only: Spotify's terms don't allow
 * saving its data, so no song names or ids may go in here.
 */
export type LogEvent =
  /** gapMs: silence between the song before and this one, if it played to the end. */
  | { kind: "song"; ours: boolean; endsAt: number; gapMs?: number }
  | {
      kind: "queued";
      number: number;
      driveLeftMs: number | null;
      songLeftMs: number;
      favourite: boolean;
    }
  | { kind: "nothing fits"; driveLeftMs: number | null; songLeftMs: number }
  | { kind: "arrived"; arrivedAt: number; tripId?: string }
  | { kind: "paused"; duringOurs: boolean; arrived: boolean }
  /** Spotify had nothing at all, or a song that was paused. */
  | { kind: "not playing"; reported: "nothing" | "paused"; arrived: boolean }
  | { kind: "playing again"; afterMs: number };

export type DjSong = Song & { name: string };

export type Deps = {
  playing(): Promise<Playing>;
  /** `fresh` asks Google now; otherwise the last stored reading is used. */
  drive(fresh: boolean): Promise<Drive>;
  queue(uri: string): Promise<void>;
  pause(): Promise<void>;
  pick(gapMs: number, pool: DjSong[], played: string[], plan: Plan<DjSong>): DjSong | null;
  now(): number;
  log(event: LogEvent): void;
};

export type DjState = {
  pool: DjSong[];
  /** Songs to play in order, and the favourites to end on. */
  plan: Plan<DjSong>;
  played: string[];
  /** The song that was playing when we queued one, so we queue once per song. */
  queuedDuring: { uri: string; leftMs: number } | null;
  next: DjSong | null;
  /** Songs the user added themselves that are still waiting in Spotify's queue. */
  added: DjSong[];
  /** Our first song is queued as soon as it can be, so an early skip lands on it. */
  firstPending: boolean;
  songsQueued: number;
  remainingMs: number | null;
  pauseNext: boolean;
  ending: Ending;
  /** How far the last few songs overlapped (crossfade), newest last. */
  overlaps: number[];
  /** Uris we queued, to tell our songs from Spotify's own. */
  ours: Set<string>;
  /** The song playing at the last look, and when its full length is up. */
  current: { uri: string; ours: boolean; fullEndsAt: number } | null;
  /** The latest of our songs: when it ended (or will), and if it was cut short. */
  lastOurs: { endsAt: number; cutShort: boolean } | null;
  arrivedAt: number | null;
  /** Since when Spotify has said that nothing is playing. */
  silentSince: number | null;
  /** Arrived: when to stop checking that the music has really stopped. */
  watchUntil: number | null;
  saidNothingFits: boolean;
  /** One line for the app's screen. */
  note: string;
};

export type Step = { stop: string } | { waitMs: number };

export function newState(
  pool: DjSong[],
  before?: DjState,
  ending: Ending = DEFAULT_ENDING,
  plan: Plan<DjSong> = { first: [], last: [] },
): DjState {
  return {
    pool,
    plan,
    played: stillPlayed(before?.played ?? [], plan),
    // Starting again during the same song must not queue a second one.
    queuedDuring: before?.queuedDuring ?? null,
    next: null,
    added: [],
    firstPending: true,
    songsQueued: 0,
    remainingMs: null,
    pauseNext: false,
    ending,
    overlaps: before?.overlaps ?? [],
    ours: before?.ours ?? new Set(),
    current: null,
    lastOurs: null,
    arrivedAt: null,
    silentSince: null,
    watchUntil: null,
    saidNothingFits: false,
    note: "Starting…",
  };
}

/**
 * Spotify sometimes plays another copy of a song under a different id, without
 * saying so. The name and length still match, so use the playlist's own id.
 */
function knownUri(s: DjState, song: NonNullable<NonNullable<Playing>["song"]>): string {
  const lengthMs = song.leftMs + song.playedMs;
  const same = (other: DjSong) =>
    other.uri === song.uri ||
    (other.name === song.name && Math.abs(other.duration_ms - lengthMs) <= 2_000);
  if (s.next && same(s.next)) return s.next.uri; // most likely the one we queued
  const added = s.added.find(same);
  if (added) return added.uri;
  if (s.pool.some((other) => other.uri === song.uri)) return song.uri;
  return s.pool.find(same)?.uri ?? song.uri;
}

/**
 * Songs heard earlier are normally skipped, but one that was asked for by name
 * plays again, unless it's the song on now or the one already queued.
 */
function stillPlayed(played: string[], plan: Plan): string[] {
  const chosen = new Set([...plan.first, ...plan.last].map((s) => s.uri));
  return played.filter((uri, i) => !chosen.has(uri) || i >= played.length - 2);
}

/** Remembers when songs start and end, for the drive log. */
function watchSong(s: DjState, d: Deps, uri: string, leftMs: number, playedMs: number) {
  const ours = s.ours.has(uri);
  const fullEndsAt = d.now() + leftMs;
  if (s.current?.uri !== uri) {
    const startedAt = d.now() - playedMs;
    const gapMs = s.current ? Math.round(startedAt - s.current.fullEndsAt) : NaN;
    if (Math.abs(gapMs) <= MAX_OVERLAP_MS) {
      // The song before played to its end, or to where this one faded in.
      s.overlaps = [...s.overlaps, Math.max(0, -gapMs)].slice(-3);
      if (s.current?.ours) s.lastOurs = { endsAt: startedAt, cutShort: false };
    } else {
      noteCutShort(s, d.now());
    }
    s.saidNothingFits = false;
    // A bigger difference means a skip or a pause, not a gap.
    const timing = Math.abs(gapMs) <= MAX_OVERLAP_MS ? { gapMs } : {};
    d.log({ kind: "song", ours, endsAt: fullEndsAt, ...timing });
  }
  s.current = { uri, ours, fullEndsAt };
  if (ours) s.lastOurs = { endsAt: fullEndsAt - overlapOf(s.overlaps), cutShort: false };
}

/**
 * How long before a song's end the next one fades in. Spotify doesn't tell apps
 * about the crossfade setting, so it's learned from the last few song changes.
 * The largest is used: allowing too much is better than hearing the next song.
 */
export function overlapOf(overlaps: number[]): number {
  return Math.max(0, ...overlaps);
}

/** If our song should still be playing but isn't, it was skipped or paused. */
function noteCutShort(s: DjState, now: number) {
  if (s.current?.ours && s.lastOurs && now < s.lastOurs.endsAt - 5_000) {
    s.lastOurs = { endsAt: now, cutShort: true };
  }
}

/** How long after arriving our music ended (negative = before), if known. */
export function endingOf(s: DjState): { lateMs: number; cutShort: boolean } | null {
  if (s.arrivedAt === null || !s.lastOurs) return null;
  return { lateMs: s.lastOurs.endsAt - s.arrivedAt, cutShort: s.lastOurs.cutShort };
}

/** The same, in words. */
export function describeEnding(s: DjState): string | null {
  const ending = endingOf(s);
  if (!ending) return null;
  if (ending.cutShort) return "The last song was skipped or paused, so the timing doesn't count";
  const seconds = Math.round(Math.abs(ending.lateMs) / 1000);
  if (seconds <= 5) return "The music ended right as you arrived";
  return `The music ended ${seconds} s ${ending.lateMs > 0 ? "after" : "before"} you arrived`;
}

/** True when the queue call certainly failed, as opposed to timing out. */
function definitelyFailed(e: unknown): boolean {
  return typeof (e as { status?: unknown })?.status === "number";
}

/**
 * The user queued a song themselves. It counts as ours, and nothing else is
 * queued until it's playing: only then is it known how much time is left.
 */
export function addSong(s: DjState, song: DjSong): void {
  s.added.push(song);
  s.ours.add(song.uri);
}

/** Switches what happens on arrival, even in the last seconds before the pause. */
export function changeEnding(s: DjState, ending: Ending): void {
  s.ending = ending;
  s.pauseNext = false; // the next look decides again
}

/** The songs still to come, with their lengths, for the app's picture of the trip. */
export function songsLeft(s: DjState) {
  const next = s.next ?? s.added[0] ?? null;
  return {
    nextMs: next?.duration_ms ?? null,
    favouritesLeft: s.plan.last
      .filter((song) => !s.played.includes(song.uri) && song.uri !== next?.uri)
      .map(({ name, duration_ms }) => ({ name, ms: duration_ms })),
  };
}

/** Takes added songs off the waiting list once Spotify has got to them. */
function noteAddedPlaying(s: DjState, uri: string) {
  if (s.added.length === 0 || s.current?.uri === uri) return; // still the same song
  const at = s.added.findIndex((song) => song.uri === uri);
  if (at >= 0) s.added.splice(0, at + 1); // any before it were skipped
  // Spotify only plays its own songs once the queue is empty, so none are left.
  else if (s.current && !s.ours.has(uri)) s.added = [];
}

/** One look at the music and the drive. Says how long to sleep, or to stop. */
export async function step(
  s: DjState,
  d: Deps,
  stillWanted: () => boolean = () => true,
): Promise<Step> {
  if (s.pauseNext) {
    s.pauseNext = false;
    let failed = "";
    try {
      await d.pause();
      d.log({ kind: "paused", duringOurs: s.current?.ours ?? false, arrived: true });
    } catch {
      failed = " (couldn't pause Spotify)";
    }
    return { stop: "You've arrived" + failed };
  }

  const nearlyThere = s.remainingMs !== null && s.remainingMs < NEARLY_THERE_MS;
  const longest = nearlyThere ? NEARLY_THERE_WAIT_MS : MAX_WAIT_MS;
  let drive = await d.drive(nearlyThere);
  if (!drive) return { stop: "The trip has ended" };
  s.remainingMs = drive.remainingMs;
  if (!drive.arrived) {
    // A new trip gets its own music, not the rest of the last one's.
    if (s.watchUntil !== null && s.silentSince !== null) return { stop: "You've arrived" };
    s.arrivedAt = null; // a newer trip may have taken over
    s.watchUntil = null;
  } else if (s.arrivedAt === null) {
    s.arrivedAt = drive.arrivedAt ?? d.now();
    s.watchUntil = d.now() + MAKE_SURE_MS;
    d.log({ kind: "arrived", arrivedAt: s.arrivedAt, tripId: drive.tripId });
  }

  const playing = await d.playing();
  if (!playing?.isPlaying) {
    if (s.silentSince === null) {
      s.silentSince = d.now();
      const reported = playing?.song ? "paused" : "nothing";
      d.log({ kind: "not playing", reported, arrived: drive.arrived });
    }
    if (drive.arrived) {
      noteCutShort(s, d.now());
      const watchMs = (s.watchUntil ?? 0) - d.now();
      if (s.ending === "continue" || watchMs <= 0) return { stop: "You've arrived" };
      s.note = "Arrived: making sure the music has stopped";
      return { waitMs: Math.min(NEARLY_THERE_WAIT_MS, watchMs) };
    }
    s.note = "Waiting: press play in Spotify";
    return { waitMs: NEARLY_THERE_WAIT_MS };
  }
  if (s.silentSince !== null) {
    d.log({ kind: "playing again", afterMs: d.now() - s.silentSince });
    s.silentSince = null;
  }
  if (!playing.song) {
    s.note = "Waiting for the next song";
    return { waitMs: 10_000 };
  }

  const { leftMs, playedMs } = playing.song;
  const uri = knownUri(s, playing.song);
  noteAddedPlaying(s, uri);
  watchSong(s, d, uri, leftMs, playedMs);
  // Everything below cares about when the next song takes over, fade included.
  const overlapMs = overlapOf(s.overlaps);
  const endMs = Math.max(0, leftMs - overlapMs);
  const pauseInMs = Math.max(0, endMs - (overlapMs > 0 ? PAUSE_EARLY_OVERLAP_MS : PAUSE_EARLY_MS));
  if (s.played.at(-1) !== uri && s.queuedDuring?.uri !== uri) s.played.push(uri);

  // Has the song changed (or started again) since we queued one?
  const during = s.queuedDuring;
  if (during && (during.uri !== uri || leftMs > during.leftMs + 10_000)) {
    s.queuedDuring = null;
    s.next = null;
  }

  if (drive.arrived) {
    if (s.ending === "continue") {
      // Nothing left to do, unless a song of ours is still waiting to play.
      if (!s.queuedDuring) return { stop: "You've arrived" };
      s.note = "Arrived: one more song is queued";
      return { waitMs: Math.min(endMs + 1_500, longest) };
    }
    s.note = "Arrived: pausing when this song ends";
    if (endMs <= 12_000) {
      s.pauseNext = true;
      return { waitMs: pauseInMs };
    }
    return { waitMs: Math.min(endMs - 8_000, MAX_WAIT_MS) };
  }

  if (s.queuedDuring) {
    s.note = "Next song is queued";
    return { waitMs: Math.min(endMs + 1_500, longest) };
  }
  if (s.added.length > 0) {
    s.note = "The song you added is next";
    return { waitMs: Math.min(endMs + 1_500, longest) };
  }
  const early = endMs > LEAD_MS;
  const justWait = () => {
    s.note = "Playing";
    return { waitMs: Math.min(Math.max(1_000, endMs - LEAD_MS), longest) };
  };
  if (early && !s.firstPending) return justWait();

  // Time to choose a song: decide with the newest estimate there is.
  if (!nearlyThere) {
    drive = await d.drive(true);
    if (!drive) return { stop: "The trip has ended" };
    s.remainingMs = drive.remainingMs;
  }
  if (drive.arrived) return { waitMs: 0 };
  if (!stillWanted()) return { stop: "Stopped" };

  // Queueing early is only worth it with a trip time to budget with.
  if (early && drive.remainingMs === null) return justWait();
  s.firstPending = false;

  // No estimate yet (Maps hasn't started): the end is nowhere near.
  let gapMs = drive.remainingMs === null ? Infinity : drive.remainingMs - endMs;
  if (endMs <= LAST_CALL_MS) gapMs = Math.max(gapMs, LAST_CALL_MS);
  const song = choose(s, d, gapMs, overlapMs);
  if (!song && early) return justWait(); // the estimate may change by the end
  if (!song) {
    s.note = "This is the last song for this trip";
    if (!s.saidNothingFits) {
      s.saidNothingFits = true;
      d.log({ kind: "nothing fits", driveLeftMs: drive.remainingMs, songLeftMs: leftMs });
    }
    // Ask again shortly: a new estimate may still make room for another.
    return { waitMs: Math.min(endMs + 1_500, endMs > 15_000 ? 10_000 : 5_000) };
  }

  s.queuedDuring = { uri, leftMs };
  s.ours.add(song.uri);
  try {
    await d.queue(song.uri);
  } catch (e) {
    // After a timeout it may have been queued, so don't risk adding it twice.
    if (definitelyFailed(e)) s.queuedDuring = null;
    throw e;
  }
  s.played.push(song.uri);
  s.next = song;
  s.songsQueued++;
  d.log({
    kind: "queued",
    number: s.songsQueued,
    driveLeftMs: drive.remainingMs,
    songLeftMs: leftMs,
    favourite: s.plan.last.some((f) => f.uri === song.uri),
  });
  s.note = "Next song is queued";
  return { waitMs: Math.min(endMs + 1_500, longest) };
}

/** Asks the picker, counting each song only up to where the next fades in. */
function choose(s: DjState, d: Deps, gapMs: number, overlapMs: number): DjSong | null {
  if (overlapMs === 0) return d.pick(gapMs, s.pool, s.played, s.plan);
  const heard = (songs: DjSong[]) =>
    songs.map((song) => ({ ...song, duration_ms: Math.max(1, song.duration_ms - overlapMs) }));
  const plan = { first: heard(s.plan.first), last: heard(s.plan.last) };
  const chosen = d.pick(gapMs, heard(s.pool), s.played, plan);
  return s.pool.find((song) => song.uri === chosen?.uri) ?? null;
}
