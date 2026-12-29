// The drive log: one file per drive in Apps/Web/data/drives/<user id>
// (gitignored), one JSON line per event, to check afterwards how well the music fitted.
// Times and counts only, never song names or ids (see LogEvent).
import { promises as fs } from "node:fs";
import path from "node:path";
import { dataDir } from "@/app/account/util/db";
import type { Ending, LogEvent } from "./djSteps";

type Entry =
  | LogEvent
  | { kind: "started"; tripId?: string; songs: number; chosen: number; favourites: number; ending: Ending }
  | { kind: "ending changed"; ending: Ending }
  | { kind: "error"; status?: number }
  | { kind: "finished"; reason: string; songsQueued: number; ending: Ending; lateMs?: number; cutShort?: boolean };

export type DriveLog = (entry: Entry) => void;

export function newLog(userId: string): DriveLog {
  const dir = path.join(dataDir(), "drives", userId);
  const file = path.join(dir, new Date().toISOString().replace(/[:.]/g, "-") + ".jsonl");
  // Each write waits for the one before it, so the lines stay in order.
  let writing: Promise<unknown> = fs.mkdir(dir, { recursive: true });

  return (entry) => {
    const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n";
    writing = writing
      .then(() => fs.appendFile(file, line, "utf8"))
      // A log that can't be written must never stop the music.
      .catch((e) => console.warn("[dj] couldn't write the drive log:", e));
  };
}
