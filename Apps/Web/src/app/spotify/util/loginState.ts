// Ties a Spotify login to the user who started it. The random `state` goes to
// Spotify and comes back with the login. Whoever finishes must be the same
// user, so nobody can be tricked into connecting their Spotify to someone
// else's account by opening that person's link.
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/app/account/util/db";

const LASTS_MS = 10 * 60 * 1000;

const hash = (state: string) => createHash("sha256").update(state).digest("hex");

export function startLogin(userId: string, now = Date.now()): string {
  const state = randomBytes(24).toString("base64url");
  db().prepare("DELETE FROM login_states WHERE expires_at < ?").run(now);
  db()
    .prepare("INSERT INTO login_states (state_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hash(state), userId, now + LASTS_MS);
  return state;
}

/** True if this user started this login recently. Each state works once. */
export function finishLogin(userId: string, state: string, now = Date.now()): boolean {
  const { changes } = db()
    .prepare("DELETE FROM login_states WHERE state_hash = ? AND user_id = ? AND expires_at >= ?")
    .run(hash(state), userId, now);
  return changes === 1;
}
