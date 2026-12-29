// Which ending each user wants (see ENDINGS in djSteps.ts), chosen in the app
// and kept for their next drives.
import { db } from "@/app/account/util/db";
import { DEFAULT_ENDING, ENDINGS, type Ending } from "./djSteps";

export function isEnding(value: unknown): value is Ending {
  return (ENDINGS as readonly unknown[]).includes(value);
}

export async function readEnding(userId: string): Promise<Ending> {
  const row = db().prepare("SELECT ending FROM users WHERE id = ?").get(userId);
  return isEnding(row?.ending) ? row.ending : DEFAULT_ENDING; // not chosen yet
}

export async function saveEnding(userId: string, ending: Ending): Promise<void> {
  db().prepare("UPDATE users SET ending = ? WHERE id = ?").run(ending, userId);
}
