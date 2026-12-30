// What testers send from the Feedback box in Settings.
// Jerry reads it with: npm run users -- feedback [name]
import { db } from "./db";

export type Feedback = { message: string; appVersion: string; phone: string };
export type SentFeedback = Feedback & { name: string; sentAt: number };

/** The app's box stops at the same length (settings.tsx). */
export const MAX_MESSAGE = 2000;

/** Checks what the app sent. Null if there's no message, or it's too long. */
export function readFeedback(body: unknown): Feedback | null {
  const { message, appVersion, phone } = (body ?? {}) as Record<string, unknown>;
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || text.length > MAX_MESSAGE) return null;
  return { message: text, appVersion: detail(appVersion), phone: detail(phone) };
}

/** Nice to have: a message is never refused because one of these is odd. */
function detail(value: unknown): string {
  return (typeof value === "string" && value.trim().slice(0, 100)) || "unknown";
}

export function saveFeedback(userId: string, { message, appVersion, phone }: Feedback, now = Date.now()): void {
  db()
    .prepare("INSERT INTO feedback (user_id, sent_at, message, app_version, phone) VALUES (?, ?, ?, ?, ?)")
    .run(userId, now, message, appVersion, phone);
}

/** Newest first: one user's, or everyone's. */
export function listFeedback(userId?: string): SentFeedback[] {
  const rows = db()
    .prepare(
      `SELECT users.name, sent_at AS sentAt, message, app_version AS appVersion, phone
       FROM feedback JOIN users ON users.id = feedback.user_id
       WHERE ? IS NULL OR user_id = ?
       ORDER BY sent_at DESC, feedback.id DESC`,
    )
    .all(userId ?? null, userId ?? null);
  return rows.map((row) => ({ ...row }) as SentFeedback);
}
