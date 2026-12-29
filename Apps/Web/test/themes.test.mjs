// Run with: npm run test:google
// The app's themes: reading the saved choice, and whether the text can be read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { readChoice, themeFor, themes } from "../../Android/src/theme/themes.ts";

const usual = { theme: "road", darkAtNight: true };

test("nothing saved, or something unreadable: the usual theme", () => {
  for (const stored of [null, "", "{oops", "null", "7", "[]", '{"theme":"signs"}', '{"theme":"toString"}']) {
    assert.deepEqual(readChoice(stored), usual, String(stored));
  }
});

test("a saved choice comes back as it was", () => {
  const saved = { theme: "tape", darkAtNight: false };
  assert.deepEqual(readChoice(JSON.stringify(saved)), saved);
});

test("one damaged setting doesn't lose the other", () => {
  assert.deepEqual(readChoice('{"theme":"tape","darkAtNight":"yes"}'), { theme: "tape", darkAtNight: true });
  assert.deepEqual(readChoice('{"theme":"signs","darkAtNight":false}'), { theme: "road", darkAtNight: false });
});

// How far apart two colours are in brightness, from 1 to 21. 4.5 is the usual least for text.
function contrast(a, b) {
  const [light, dark] = [a, b].map(brightness).sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
function brightness(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const ON = {
  background: ["heading", "headingSoft"],
  place: ["placeText"],
  mode: ["modeText"],
  modeChosen: ["modeChosenText"],
  panel: ["panelText", "panelSoft"],
  button: ["buttonText"],
  second: ["secondText"],
  sheet: ["text", "soft", "added", "warn"],
  field: ["text", "soft"],
  chosen: ["chosenText"],
};

for (const [name, { day, night }] of Object.entries(themes)) {
  for (const [when, { colors, picture }] of Object.entries({ day, night })) {
    test(`${name} by ${when}: every text colour can be read on what's behind it`, () => {
      for (const [behind, texts] of Object.entries(ON)) {
        for (const text of texts) {
          const ratio = contrast(colors[text], colors[behind]);
          assert.ok(ratio >= 4.5, `${text} on ${behind} is only ${ratio.toFixed(2)}`);
        }
      }
      const pairs =
        picture.kind === "road"
          ? [["labelText", "nextLabel"], ["labelText", "choosingLabel"], ["labelText", "favourite"]]
          : [["pen", "paper"], ["cardText", "card"], ["cardSoft", "card"]];
      for (const [text, behind] of pairs) {
        const ratio = contrast(picture[text], picture[behind]);
        assert.ok(ratio >= 4.5, `${text} on ${behind} is only ${ratio.toFixed(2)}`);
      }
    });
  }
}

test("dark only when the switch is on and the phone is dark", () => {
  const { day, night } = themes.tape;
  assert.equal(themeFor({ theme: "tape", darkAtNight: true }, true), night);
  assert.equal(themeFor({ theme: "tape", darkAtNight: true }, false), day);
  assert.equal(themeFor({ theme: "tape", darkAtNight: false }, true), day);
});

test("only the themes and pictures name real colours, so no screen is left behind when the theme changes", () => {
  const app = new URL("../../Android/src/", import.meta.url);
  const screens = readdirSync(app, { recursive: true })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.tsx?$/.test(file) && !/^(theme|pictures)\//.test(file));
  assert.ok(screens.length > 20, "found the app's files");
  for (const file of screens) {
    const found = readFileSync(new URL(file, app), "utf8").match(/["'`]#[0-9a-f]{3,8}["'`]|\b(rgb|hsl)a?\(/gi);
    assert.equal(found, null, `${file} has its own colour: ${found}`);
  }
});
