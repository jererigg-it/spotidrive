// Run with: npm run test:google
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_POLL_OPTIONS as O,
  TRIP_LIFETIME_MS,
  nextPoll,
  optionsFromEnv,
  pollDeadline,
} from "../src/app/google/util/pollPolicy.ts";

const now = Date.parse("2026-11-26T18:00:00Z");
const base = { now, deadline: now + 60 * 60_000, consecutiveErrors: 0 };

test("polls fast while ENROUTE and slowly otherwise", () => {
  assert.deepEqual(nextPoll({ ...base, state: "ENROUTE" }), { stop: false, delayMs: O.activeMs });
  for (const state of ["NEW", "SUSPENDED", "STATE_UNSPECIFIED", null]) {
    assert.deepEqual(nextPoll({ ...base, state }), { stop: false, delayMs: O.idleMs }, String(state));
  }
});

test("stops on terminal states", () => {
  for (const state of ["ARRIVED", "FAILED", "CLIENT_ERROR"]) {
    const d = nextPoll({ ...base, state });
    assert.equal(d.stop, true, state);
  }
});

test("stops at the deadline and never sleeps past it", () => {
  assert.equal(nextPoll({ ...base, state: "ENROUTE", deadline: now }).stop, true);
  const d = nextPoll({ ...base, state: "SUSPENDED", deadline: now + 5_000 });
  assert.deepEqual(d, { stop: false, delayMs: 5_000 });
});

test("backs off exponentially on errors, capped, then gives up", () => {
  const err = (n) => nextPoll({ ...base, state: "ENROUTE", consecutiveErrors: n, errorCode: 14 });
  assert.deepEqual(err(1), { stop: false, delayMs: O.activeMs });
  assert.deepEqual(err(2), { stop: false, delayMs: O.activeMs * 2 });
  assert.deepEqual(err(3), { stop: false, delayMs: O.activeMs * 4 });
  assert.deepEqual(err(10), { stop: false, delayMs: O.maxBackoffMs });
  assert.equal(err(O.maxErrors).stop, true);
});

test("stops immediately when Google or our store no longer has the trip", () => {
  assert.equal(nextPoll({ ...base, state: "ENROUTE", consecutiveErrors: 1, errorCode: 5 }).stop, true);
  assert.equal(nextPoll({ ...base, state: null, missing: true }).stop, true);
});

test("pollDeadline prefers the token expiry, else creation + 12 h", () => {
  assert.equal(pollDeadline("2026-11-26T10:00:00Z", "2026-11-26T21:00:00Z"), Date.parse("2026-11-26T21:00:00Z"));
  assert.equal(pollDeadline("2026-11-26T10:00:00Z", null), Date.parse("2026-11-26T10:00:00Z") + TRIP_LIFETIME_MS);
});

test("optionsFromEnv validates NAVCONNECT_POLL_SECONDS", () => {
  assert.equal(optionsFromEnv(undefined), O);
  assert.equal(optionsFromEnv("abc"), O);
  assert.equal(optionsFromEnv("2"), O);
  assert.equal(optionsFromEnv("10").activeMs, 10_000);
  assert.equal(optionsFromEnv("10").idleMs, 40_000);
});
