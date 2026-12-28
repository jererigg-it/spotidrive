// Encrypts what the server must be able to read back, i.e. Spotify logins, so
// a copy of the database alone is useless. The key (TOKEN_KEY) lives in
// .env.local, never in the database folder.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** Throws if TOKEN_KEY is missing or wrong. Also called when the server starts. */
export function key(): Buffer {
  const hex = process.env.TOKEN_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error("TOKEN_KEY must be 64 hex characters (see Apps/Web/.env.example)");
  }
  return Buffer.from(hex, "hex");
}

/** `owner` is checked again by unlock, so a value can't be moved to another user. */
export function lock(text: string, owner: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** The original text, or null if it was changed, moved or locked with another key. */
export function unlock(locked: string, owner: string): string | null {
  const secret = key(); // outside the try: a missing key is a setup mistake, not bad data
  try {
    const raw = Buffer.from(locked, "base64");
    const decipher = createDecipheriv("aes-256-gcm", secret, raw.subarray(0, 12), { authTagLength: 16 })
      .setAAD(Buffer.from(owner))
      .setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
