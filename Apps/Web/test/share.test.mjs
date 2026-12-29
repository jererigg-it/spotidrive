// Run with: npm run test:google
import { test } from "node:test";
import assert from "node:assert/strict";
import "../scripts/ts-paths.mjs";
import {
  destinationFromUrl,
  formatLatLng,
  isAllowedRedirectHost,
  isShortLink,
  parseShared,
} from "../src/app/google/util/share.ts";

test("Google Maps place share: uses the name and address text", () => {
  const p = parseShared("Calgary Tower\n101 9 Ave SW, Calgary, AB T2P 1J9\nhttps://maps.app.goo.gl/AbC123");
  assert.deepEqual(p, {
    destination: "Calgary Tower, 101 9 Ave SW, Calgary, AB T2P 1J9",
    shortLink: null,
    source: "text",
  });
});

test("short link only: needs resolving", () => {
  assert.deepEqual(parseShared("https://maps.app.goo.gl/AbC123"), {
    destination: null,
    shortLink: "https://maps.app.goo.gl/AbC123",
    source: null,
  });
});

test("Waze link: coordinates win over surrounding text", () => {
  const p = parseShared("Meet me at the tower https://waze.com/ul?ll=51.04423,-114.06305&navigate=yes");
  assert.equal(p.destination, "51.04423,-114.06305");
  assert.equal(p.source, "coordinates");
});

test("full Google Maps URL: place pin beats viewport", () => {
  const url =
    "https://www.google.com/maps/place/Calgary+Tower/@51.0440,-114.0700,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d51.0442342!4d-114.0630522";
  assert.deepEqual(destinationFromUrl(url), { destination: "51.044234,-114.063052", source: "coordinates" });
});

test("full Google Maps URL: query params and place names", () => {
  assert.deepEqual(destinationFromUrl("https://www.google.com/maps/search/?api=1&query=51.1,-114.2"), {
    destination: "51.1,-114.2",
    source: "coordinates",
  });
  assert.deepEqual(destinationFromUrl("https://maps.google.com/?q=Calgary+Zoo"), {
    destination: "Calgary Zoo",
    source: "query",
  });
  assert.deepEqual(destinationFromUrl("https://www.google.com/maps/place/Calgary+Zoo/"), {
    destination: "Calgary Zoo",
    source: "query",
  });
});

test("shared directions: where they end, not where they start", () => {
  const dir = (path) => destinationFromUrl("https://www.google.com/maps/dir/" + path)?.destination ?? null;
  const TOWER = "!1m5!1m4!1s0x1:0x2!8m2!3d51.044308!4d-114.063091";
  const ZOO = "!1m5!1m4!1s0x3:0x4!8m2!3d51.0459!4d-114.023673";
  // As Google Maps on Android shares it (28 Dec 2026).
  assert.equal(dir(`Calgary+Tower/Calgary+Zoo/data=!4m14!4m13${TOWER}${ZOO}!3e2?utm_source=x`), "51.0459,-114.023673");
  // From "your location", which has no place of its own.
  assert.equal(dir(`/Calgary+Zoo/data=!4m9!4m8!1m0${ZOO}!3e3`), "51.0459,-114.023673");
  // The website's format: longitude first, plus the middle of the map.
  assert.equal(dir("Calgary+Tower/Calgary+Zoo/@51.04,-114.04,14z/data=!4m14!4m13!1m5!1m1!1s0x1:0x2!2m2!1d-114.063091!2d51.044308!1m5!1m1!1s0x3:0x4!2m2!1d-114.023673!2d51.0459!3e2"), "51.0459,-114.023673");
  // The end has no coordinates: use its name, never the start's coordinates.
  assert.equal(dir(`Calgary+Tower/Calgary+Zoo/data=!4m10!4m9${TOWER}!1m1!1s0x3:0x4!3e2`), "Calgary Zoo");
  assert.equal(dir("Calgary+Tower/51.0459,-114.023673/@51.04,-114.04,14z"), "51.0459,-114.023673");
  assert.equal(dir("Calgary+Tower/Calgary+Zoo"), "Calgary Zoo");
  // No end chosen yet: better to ask than to guess.
  assert.equal(dir(`Calgary+Tower//@51.04,-114.04,14z/data=!4m8!4m7${TOWER}!1m0`), null);
  assert.equal(dir("?api=1&origin=Calgary+Tower&destination=Calgary+Zoo"), "Calgary Zoo");
});

test("unknown hosts are ignored", () => {
  assert.equal(destinationFromUrl("https://evil.example/maps/place/x/@1,2"), null);
  assert.equal(destinationFromUrl("not a url"), null);
});

test("plain coordinates as text", () => {
  assert.equal(parseShared("51.0447, -114.0719").destination, "51.0447,-114.0719");
});

// What Maps really sends when you share while navigating (28 Dec 2026).
const PROGRESS = "I’m on my way. See my trip progress and arrival time on Maps: https://maps.app.goo.gl/AbC123";

test("trip progress has no destination: says to share the place instead", async () => {
  const { ShareError, resolveShared } = await import("../src/app/google/util/shareResolve.ts");
  await assert.rejects(resolveShared(PROGRESS), (e) => e instanceof ShareError && /share the place instead/i.test(e.message));
});

test("nothing usable", () => {
  assert.deepEqual(parseShared("hi"), { destination: null, shortLink: null, source: null });
});

test("coordinate validation", () => {
  assert.equal(formatLatLng(91, 0), null);
  assert.equal(formatLatLng(0, 181), null);
  assert.equal(formatLatLng(51.12345678, -114), "51.123457,-114");
});

test("redirect allowlist only covers Google hosts", () => {
  assert.equal(isShortLink("https://maps.app.goo.gl/x"), true);
  assert.equal(isShortLink("https://bit.ly/x"), false);
  assert.equal(isAllowedRedirectHost("www.google.com"), true);
  assert.equal(isAllowedRedirectHost("www.google.ca"), true);
  assert.equal(isAllowedRedirectHost("consent.google.com"), true);
  assert.equal(isAllowedRedirectHost("google.com.evil.example"), false);
  assert.equal(isAllowedRedirectHost("notgoogle.com"), false);
});
