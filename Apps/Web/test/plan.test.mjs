// Run with: npm run test:google
import { test } from "node:test";
import assert from "node:assert/strict";
import { makePlan } from "../src/app/drive/util/plan.ts";

const songs = ["a", "b", "c", "d"].map((uri) => ({ uri, duration_ms: 200_000 }));
const uris = ({ first, last }) => [first.map((s) => s.uri).join(""), last.map((s) => s.uri).join("")];

test("no mode means shuffle, as older versions of the app send", () => {
  assert.deepEqual(uris(makePlan(songs, {})), ["", ""]);
  assert.deepEqual(uris(makePlan(songs, { mode: "shuffle", favourites: ["c"] })), ["", "c"]);
});

test("in order runs from the chosen song to the end", () => {
  assert.deepEqual(uris(makePlan(songs, { mode: "order", start: "b", favourites: ["d"] })), ["bcd", "d"]);
  assert.ok("error" in makePlan(songs, { mode: "order", start: "zzz" }));
});

test("picks keep the order they were picked in; unknown and repeated ones are dropped", () => {
  assert.deepEqual(uris(makePlan(songs, { mode: "pick", picks: ["d", "a", "x", "d", 5, null] })), ["da", ""]);
  assert.deepEqual(uris(makePlan(songs, { mode: "pick", favourites: ["a"] })), ["", "a"]);
});

test("refuses nonsense", () => {
  for (const body of [{ mode: "pick" }, { mode: "pick", picks: "abc" }, { mode: "loud" }, { mode: "order" }]) {
    assert.ok("error" in makePlan(songs, body), JSON.stringify(body));
  }
});
