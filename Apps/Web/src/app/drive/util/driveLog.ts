// The drive log: one file per drive in Apps/Web/data/drives (gitignored), one
// JSON line per event, to check afterwards how well the music fitted.
// Times and counts only, never song names or ids (see LogEvent).
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Ending, LogEvent } from "./djSteps";

type Entry =
  | LogEvent
  | { kind: "started"; tripId?: string; songs: number; chosen: number; favourites: number; ending: Ending }
  | { kind: "ending changed"; ending: Ending }
  | { kind: "error"; status?: number }
  | { kind: "finished"; reason: string; songsQueued: number; ending: Ending; lateMs?: number; cutShort?: boolean };

export type DriveLog = (entry: Entry) => void;

const DIR = path.join(process.cwd(), "data", "drives");

export function newLog(): DriveLog {
  const file = path.join(DIR, new Date().toISOString().replace(/[:.]/g, "-") + ".jsonl");
  // Each write waits for the one before it, so the lines stay in order.
  let writing: Promise<unknown> = fs.mkdir(DIR, { recursive: true });

  return (entry) => {
    const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n";
    writing = writing
      .then(() => fs.appendFile(file, line, "utf8"))
      // A log that can't be written must never stop the music.
      .catch((e) => console.warn("[dj] couldn't write the drive log:", e));
  };
}
