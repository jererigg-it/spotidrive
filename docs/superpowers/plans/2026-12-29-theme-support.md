# Theme support (stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every screen reads its colours and corner radii from a theme that can change while the app runs, with no visible change yet.

**Architecture:** `src/theme/themes.ts` holds the themes as plain data. `src/theme/theme.tsx` holds the provider and the hooks. Styles are made once per theme and looked up by a hook, instead of being fixed when a file loads.

**Tech Stack:** Expo SDK 58, React Native 0.88, `expo-secure-store` (already installed), `node --test` in `Apps/Web`.

**Spec:** `docs/superpowers/specs/2026-12-29-themes-design.md`, stage 1 and section 1.

## Global Constraints

- No change to the look: before and after pictures of every screen must match.
- Install no packages. None of the five is needed until stage 2, so ask Jerry then.
- Colours for Road and Tape are copied from the spec's table.
- Remember the choice under its own `expo-secure-store` key, not inside `session`.
- Wording and behaviour stay as they are. Don't commit unless Jerry asks.

## Decisions

- **Both theme names show today's look for now.** `themes` maps `road` and `tape` to `today`. Stage 2 points `road` at the real Road, stage 4 does the same for Tape, and then `today` is deleted.
- **Colours are named by job** (`sheet`, `line`, `chosen`), following the spec's table, so later stages change values and not every file.
- **Left for later stages:** heading fonts (need packages), hiding the `Stack` headers (a visible change, stage 2), the dark colours (stage 5). Headers therefore keep the navigator's own colours until stage 2.
- **`userInterfaceStyle` becomes `automatic`.** Expo's SDK 58 docs say Android ignores it without `expo-system-ui`, which isn't installed, so this changes nothing visible.
- `Note` uses the second-line colour for sheets, though some notes sit on the background. Those are the same colour today and in Road, but not in Tape: sort it out when stage 2 lays the screens out.

## Review Focus

- The stored choice is missing, damaged, or names a theme that no longer exists: use Road, never crash.
- The phone's storage can't be read or written: the app still opens, and the theme still changes.
- The theme changes while a list of songs is showing: memoised rows must redraw too.
- Signing out: the theme stays.
- A colour typed straight into a screen later on: a test must catch it.

---

### Task 1: The themes and the hooks

**Files:**
- Create: `Apps/Android/src/theme/themes.ts`, `Apps/Android/src/theme/theme.tsx`
- Test: `Apps/Web/test/themes.test.mjs`

**Interfaces, `themes.ts` (no React, so Node can test it):**
- `type Theme = { statusBar: "dark" | "light"; colors: {...}; radius: { field; button; card; sheet } }`
- `type ThemeName = "road" | "tape"`
- `type ThemeChoice = { theme: ThemeName; darkAtNight: boolean }`
- `today`, `road`, `tape: Theme`; `themes: Record<ThemeName, Theme>`
- `readChoice(stored: string | null): ThemeChoice`

**Interfaces, `theme.tsx`:**
- `<ThemeProvider>`, `useTheme(): Theme`
- `useThemeChoice(): { choice: ThemeChoice; choose: (change: Partial<ThemeChoice>) => void }`
- `themedStyles<T>(make: (theme: Theme) => T): () => T`, a hook that makes the styles once per theme

- [ ] **Step 1: Write the failing tests**
  - `readChoice(null)`, `readChoice("{oops")`, `readChoice("null")`, `readChoice('{"theme":"signs"}')` all give `{ theme: "road", darkAtNight: true }` (the switch is drawn as on).
  - `readChoice('{"theme":"tape","darkAtNight":false}')` gives it back unchanged.
  - In Road and Tape, each text colour has a contrast of at least 4.5 against what it sits on.
- [ ] **Step 2: Run `node --test test/themes.test.mjs` in `Apps/Web`.** Expected: fails, no such file.
- [ ] **Step 3: Write both files.** Read the choice with the synchronous `SecureStore.getItem("theme")`, so there's no flash of the wrong theme. Save with `setItemAsync`, ignoring failures.
- [ ] **Step 4: Run the test again.** Expected: passes.

### Task 2: Use the theme everywhere

**Files:**
- Modify: `src/components/ui.tsx` (`colors` and `styles` go; `useStyles()` replaces `styles`), `src/app/_layout.tsx` (provider outside `Screens`, status bar follows the theme), and every file that imports `colors` or `styles`
- Modify: `app.json`
- Test: `Apps/Web/test/themes.test.mjs`

- [ ] **Step 1: Take the "before" pictures** on the S23, using a test copy of the app beside the real one and a pretend server.
- [ ] **Step 2: Add a failing test:** no file in `Apps/Android/src` outside `theme/` contains a hex or `rgb()` colour.
- [ ] **Step 3: Change the files.** `ArrivalChoice` and `ModePicker` make their own styles with `themedStyles`.
- [ ] **Step 4: Run `npx tsc --noEmit` in `Apps/Android` and `npm run test:google` in `Apps/Web`.** Expected: both pass.

### Task 3: Check it on the phone

- [ ] **Step 1: Take the "after" pictures** and compare them with the "before" ones pixel by pixel, leaving out clocks.
- [ ] **Step 2: Prove that switching works.** Temporarily point `themes` at the real Road and Tape and add a button to Settings that swaps them. Check that no old colour is left, that the song list redraws, and that the choice survives a restart. Then remove both temporary changes.
- [ ] **Step 3: Add a session to `PROGRESS.md`** listing every new file.
- [ ] **Step 4: Remove the test app from the S23, show Jerry the result, and stop.**
