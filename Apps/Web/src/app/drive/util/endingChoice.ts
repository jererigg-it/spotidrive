// Which ending to use (see ENDINGS in djSteps.ts), chosen in the app. Saved to
// a small file so it survives restarts between test drives.
import { promises as fs } from "node:fs";
import path from "node:path";
import { DEFAULT_ENDING, ENDINGS, type Ending } from "./djSteps";

const FILE = path.join(process.cwd(), "data", "drive-ending.json");

export function isEnding(value: unknown): value is Ending {
  return (ENDINGS as readonly unknown[]).includes(value);
}

export async function readEnding(): Promise<Ending> {
  try {
    const { ending } = JSON.parse(await fs.readFile(FILE, "utf8"));
    return isEnding(ending) ? ending : DEFAULT_ENDING;
  } catch {
    return DEFAULT_ENDING; // not chosen yet, or unreadable
  }
}

export async function saveEnding(ending: Ending): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify({ ending }), "utf8");
}
