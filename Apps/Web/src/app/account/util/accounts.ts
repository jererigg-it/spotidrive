// Who's who: users, the invite codes that let a phone in, and the personal key
// each phone gets in exchange. Users are managed with scripts/users.mjs.
//
// Codes and keys are stored as SHA-256 hashes, so a copy of the database can't
// be used to sign in. A fast hash is fine here (unlike for passwords) because
// both are random: keys can't be guessed, and codes expire within two days.
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import path from "node:path";
import { dataDir, db } from "./db";

export type User = { id: string; name: string };

const INVITE_LASTS_MS = 48 * 60 * 60 * 1000;
// No 0/O, 1/I/L: they're easy to mix up when typing a code.
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

// ---- Users ----------------------------------------------------------------

export function addUser(name: string): User {
  const user = { id: randomUUID(), name: name.trim() };
  if (!user.name) throw new Error("The user needs a name");
  if (findUser(user.name)) throw new Error(`There's already a user called ${user.name}`);
  db()
    .prepare("INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)")
    .run(user.id, user.name, Date.now());
  return user;
}

export function findUser(name: string): User | null {
  const row = db().prepare("SELECT id, name FROM users WHERE name = ?").get(name.trim());
  return (row as User | undefined) ?? null;
}

export function listUsers(): (User & { phones: number; spotify: number })[] {
  return db()
    .prepare(
      `SELECT id, name,
              (SELECT COUNT(*) FROM phone_keys WHERE user_id = users.id) AS phones,
              (SELECT COUNT(*) FROM spotify_logins WHERE user_id = users.id) AS spotify
       FROM users ORDER BY name`,
    )
    .all() as (User & { phones: number; spotify: number })[];
}

/** Deletes the user and everything they own, drive logs included. */
export function removeUser(userId: string): void {
  db().prepare("DELETE FROM users WHERE id = ?").run(userId);
  rmSync(path.join(dataDir(), "drives", userId), { recursive: true, force: true });
}

// ---- Invites --------------------------------------------------------------

/** A code like K7QM-4XTP. Shown once: only its hash is kept. */
export function createInvite(userId: string, now = Date.now()): string {
  const code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
  // One unused invite per user: a new one replaces the old one.
  db()
    .prepare("INSERT OR REPLACE INTO invites (code_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(hash(code), userId, now + INVITE_LASTS_MS);
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Swaps an invite for a phone's key, or null if it's wrong, used or expired. */
export function redeemInvite(typed: string, now = Date.now()): { key: string; user: User } | null {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  // Deleting and reading it in one step means it can't be used twice.
  const invite = db()
    .prepare("DELETE FROM invites WHERE code_hash = ? RETURNING user_id, expires_at")
    .get(hash(code)) as { user_id: string; expires_at: number } | undefined;
  if (!invite || invite.expires_at < now) return null;

  const key = randomBytes(32).toString("base64url");
  db()
    .prepare("INSERT INTO phone_keys (key_hash, user_id, created_at) VALUES (?, ?, ?)")
    .run(hash(key), invite.user_id, now);
  return { key, user: userByKey(key)! };
}

// ---- Keys -----------------------------------------------------------------

export function userByKey(key: string): User | null {
  const row = db()
    .prepare(
      `SELECT users.id, users.name FROM phone_keys
       JOIN users ON users.id = phone_keys.user_id WHERE key_hash = ?`,
    )
    .get(hash(key));
  return (row as User | undefined) ?? null;
}

export function signOut(key: string): void {
  db().prepare("DELETE FROM phone_keys WHERE key_hash = ?").run(hash(key));
}

export function signOutEverywhere(userId: string): void {
  db().prepare("DELETE FROM phone_keys WHERE user_id = ?").run(userId);
}

// ---- Guessing -------------------------------------------------------------

/**
 * Blocks after `max` failures within `windowMs`. It counts everyone together,
 * because behind a proxy every caller can seem to have the same address.
 */
export function newAttemptLimit(max: number, windowMs: number) {
  let failures: number[] = [];
  return {
    blocked(now = Date.now()) {
      failures = failures.filter((at) => at > now - windowMs);
      return failures.length >= max;
    },
    failed(now = Date.now()) {
      failures.push(now);
    },
  };
}
