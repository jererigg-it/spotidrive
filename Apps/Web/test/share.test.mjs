// Run with: npm run test:google
import { test } from "node:test";
import assert from "node:assert/strict";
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

test("unknown hosts are ignored", () => {
  assert.equal(destinationFromUrl("https://evil.example/maps/place/x/@1,2"), null);
  assert.equal(destinationFromUrl("not a url"), null);
});

test("plain coordinates as text", () => {
  assert.equal(parseShared("51.0447, -114.0719").destination, "51.0447,-114.0719");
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
