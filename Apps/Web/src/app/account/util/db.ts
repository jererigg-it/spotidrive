// The database: one SQLite file, Apps/Web/data/spotidrive.db (gitignored).
// SQLite is built into Node, so there's nothing to install or run. Everything
// a person owns points at their row in `users`, and "ON DELETE CASCADE" deletes
// it with them.
//
// Every value goes in through a `?`, never by joining strings, so nothing a
// user sends can be run as SQL.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const TABLES = `
  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at INTEGER NOT NULL,
    ending     TEXT
  );
  CREATE TABLE IF NOT EXISTS invites (
    code_hash  TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS phone_keys (
    key_hash   TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS spotify_logins (
    user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    tokens     TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS login_states (
    state_hash TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS trips (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    record     TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS trips_by_user ON trips (user_id, created_at);
  CREATE TABLE IF NOT EXISTS feedback (
    id          INTEGER PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sent_at     INTEGER NOT NULL,
    message     TEXT NOT NULL,
    app_version TEXT NOT NULL,
    phone       TEXT NOT NULL
  );
`;

/** Where everything is stored. DATA_DIR is for tests and hosting. */
export function dataDir(): string {
  return process.env.DATA_DIR || path.join(process.cwd(), "data");
}

// On globalThis so dev hot-reloads don't open it again and again.
const g = globalThis as typeof globalThis & { __spotidriveDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__spotidriveDb) {
    mkdirSync(dataDir(), { recursive: true });
    const opened = new DatabaseSync(path.join(dataDir(), "spotidrive.db"));
    // WAL lets the users script write while the server is running;
    // busy_timeout makes one wait for the other instead of failing.
    opened.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    opened.exec(TABLES);
    g.__spotidriveDb = opened;
  }
  return g.__spotidriveDb;
}
