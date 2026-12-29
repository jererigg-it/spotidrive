# Two themes: Road and Tape

Jerry approved the look on 29 Dec 2026, from mock-ups. This is the handoff for Claude Code. No app code has been written yet.

- **Pictures:** `docs/design/themes/`, one PNG per screen (`road-1-where.png` to `road-9-settings.png`, and the same for `tape-`).
- **Exact colours, sizes and drawing paths:** `docs/design/themes/drawings.mjs`. Reference only: read it, don't run it.
- **Clickable version, private to Jerry:** https://claude.ai/artifact/A1Qy1S6QqThyyxxX5bgAuR

## Why

Jerry wants the app to feel fresh and exciting. The current look is a plain form in Spotify's green, which Spotify's design guidelines reserve for Spotify.

## What it does

- The whole app gets one new layout, in two themes. **Road** is the default. **Tape** is chosen in Settings.
- A theme changes only colours, heading lettering, corner radius and the picture. Layout, wording and behaviour are the same in both, so each screen is written once.
- The picture shows the trip. In Road, each song is a stretch of the road to the destination. In Tape, the trip is a cassette, and the songs are written on its card.
- **Dark at night** is a switch in Settings. When it's on, the app is dark whenever the phone is.

## Agreed

- Both themes as options in the app, on one shared layout.
- The nine screens in each theme, including the theme picker and the "Dark at night" switch.
- **The arrival choice moves.** The song screen shows "When you arrive" with a Change button, above "Start the music". Change opens the existing sheet. This replaces Next, then the sheet, then Start.
- **The car sits exactly in the middle of the road.** Jerry notices small misalignments, so check this on a real phone.

## Not included

- The app's name, icon and logo.
- `tripStep.ts`, how songs are chosen, and anything about how trips are followed.
- The third direction (Signs).

## Build order

Stop after each stage and show Jerry on a phone or the emulator.

1. **Theme support, with no change to the look.** Everything reads its colours from the theme.
2. **Road by day**, every screen.
3. **Real songs on the road** (needs a small server change).
4. **Tape, and the theme picker.**
5. **Dark at night**, both themes.

## 1. Theme support

- `colors` and `styles` in `src/components/ui.tsx` are fixed values, and 17 files import from that file. Values used in a `StyleSheet.create` at the top of a file can't change while the app runs, so those styles have to be made from the current theme.
- Suggested: `src/theme/` with the two themes as plain objects, a provider and a `useTheme()` hook. Put the provider in `_layout.tsx`, outside `Screens`.
- Remember the theme and the switch on the phone. `expo-secure-store` is already installed, so use it under its own key, not inside `session`: signing out shouldn't reset the theme.
- `app.json` has `"userInterfaceStyle": "light"`. It needs `"automatic"` before the app can tell that the phone is dark.
- The status bar is always `dark`. It has to follow the theme: dark icons on Road by day, light icons on the other three.
- The drawings have their own headings and back buttons, so hide the `Stack` headers and add the safe area at the top.

### New packages: ask Jerry before installing

| Package | For |
|---|---|
| `react-native-svg` | The pictures. Expo SDK 58 lists 15.16.0 |
| `expo-font` | The heading fonts |
| `@expo-google-fonts/lexend` | Road's lettering |
| `@expo-google-fonts/archivo` | Tape's lettering |
| `@expo-google-fonts/kalam` | Handwriting on the cassette |

Use `npx expo install`. The first two are native, so both phones need a new build. Animations can use React Native's own `Animated`.

**Tape's headings use a wide cut** (Archivo at 125% width) that isn't in the npm package, and React Native can't stretch a font. Look for a static "Archivo Expanded" file in the Google Fonts download of Archivo (open licence, OFL) and bundle that. If there isn't one, show Jerry `@expo-google-fonts/archivo-black` as the stand-in.

### Colours

| | Road | Tape |
|---|---|---|
| Background | `#FFC9A6` | `#2B57B0` |
| Heading / second line | `#331538` / `#6E3344` | `#FFFFFF` / `#D5E0F8` |
| Bottom panel / its second line | `#331538` / `#E7CFE0` | `#142A5C` / `#D5E0F8` |
| Main button / its text | `#FFD02E` / `#331538` | `#FF6A21` / `#1C1E24` |
| Second button / its text | `#5A3560` / `#FFFFFF` | `#DDE1E6` / `#1C1E24` |
| Sheet / text / second line | `#FFF6EF` / `#331538` / `#6E3344` | `#F5F6F7` / `#16224F` / `#4B5570` |
| Fields and small buttons on a sheet | `#FFE0CC` | `#DDE3F0` |
| Lines on a sheet | `#FFE0CC` | `#D3D9E8` |
| Travel mode, not chosen | `#FFE3D0` | `#DDE1E6` |
| Travel mode, chosen / its text | `#331538` / `#FFFFFF` | `#FF6A21` / `#1C1E24` |
| Chosen option on a sheet / its text | `#331538` / `#FFFFFF` | `#1E4190` / `#FFFFFF` |
| Star / its outline | `#FFC400` / `#8A5A00` | `#FF6A21` / `#B8430B` |
| "Added" | `#0E6F6A` | `#0F6B4F` |
| Corner radius | 20 (panels 32) | 12 (panels 24) |
| Heading font | Lexend 800 | Archivo 900, wide |

Song, artist and playlist names stay in the phone's own font, as Spotify recommends.

## 2. The screens

| Picture | Now in | Notes |
|---|---|---|
| 1 where | `index.tsx`, step `where` | All four travel modes show at once, instead of "Other ways" |
| 2 maps | `index.tsx`, step `maps` | "Change place" is today's "Go somewhere else" |
| 3 playlists | `Playlists.tsx` | Drawn with the playlists already loaded. Today they load on a button press: keep that, or ask Jerry |
| 4 music | `drive-music.tsx` | The road or tape replaces the bar in `Budget`. Feed it from `planPreview` |
| 4b when you arrive | `ArrivalChoice.tsx` | Same two choices, new look |
| 5 drive, 6 night | `Going.tsx`, `TripStatus.tsx`, `NowPlaying.tsx` | See "Real songs on the road" |
| 7 add | `add-song.tsx` | |
| 8 arrived | `Going.tsx`, when the trip's state is `ARRIVED` and music is still on | New. See "Arriving" |
| 9 settings | `settings.tsx` | "Change" beside Server opens the address field |

### Sizes

- The drawings are 412 × 915. Scale each picture to the phone's width, and keep the bottom panel fixed to the bottom.
- Test on the narrower S23 as well as the A52s. Large headings must shrink to fit: the time can be "1 h 12 min" or "under a minute", not just "18 min", and place names can be long addresses.
- While driving, keep the time, the song name and both buttons at least as big as drawn. The buttons are 76 high, which is Google's guidance for cars.
- Test with Android's larger text setting. Let a screen scroll before letting text get cut off.

### Things the drawings leave out, which must stay

- **Google's walking and cycling warning** (`ModePicker.tsx`). Google requires it.
- **The note about sending location** for walking, cycling and transit, "End trip", and "can't see your location".
- **"Times from Google Maps"** on trips that aren't drives.
- **Links back to Spotify** on covers and songs, and the "provided by Spotify" notes. Covers stay uncropped, with nothing drawn over them and corners of 4 at most.
- "Choose different music", and changing the arrival choice during the trip. There's no room for them on the drive screen as drawn. Suggested: tapping the song panel opens a sheet with both, plus "Open in Spotify". Show Jerry first.
- "In order" and "Pick songs": the start marker, the pick numbers and "doesn't fit".
- Distance left, playlist, songs queued and the DJ's note. Suggested: put them in the same sheet.
- Every loading, empty, offline and error message, "Try again", and how the last trip went.
- In Settings: "Open Spotify's apps page", the sign-out warning and the build details.
- Screens with no drawing: join, connect Spotify, `spotify-login`, share and the agreement. Use the same heading, sheet and buttons, with no picture.

### Who is on the road (added 29 Dec)

Jerry asked for a different avatar for each way to travel: a car for Drive, a bus for Transit, a stick man for Walk and a bike for Cycle. Road only: Tape has nobody on the road.

- Picture: `docs/design/themes/road-1b-ways-to-travel.png`. The shapes are in `Apps/Android/src/pictures/Traveller.tsx`.
- On "Where to?" the avatar changes as soon as a way to travel is tapped. During the trip and on arrival it follows the trip's own `mode`.
- "Over to Maps" only shows for drives, so it always has the car.
- All four stand on the same spot, in the middle of the road. While music plays, the car and bus hum, the stick man steps and the bike leans from side to side.

## 3. Real songs on the road

The drive picture needs more than the server sends. `djStatus` in `Apps/Web/src/app/drive/util/dj.ts` gives the next song's name and a count of favourites, with no lengths or favourite names.

| Stretch of road | Colour by day | Needs |
|---|---|---|
| Song playing now, what's left of it | `#FFFFFF` | Already in `/spotify/api/playing` (`progress_ms`, `duration_ms`) |
| Next song | `#FFB3C4` | **New:** its length |
| Still choosing | Bare road with dashes | The time left over |
| Favourites still to play | `#FFD02E` | **New:** names and lengths, from `plan.last` without those already played |

- Add these as new optional fields, and leave the existing ones alone, so the app already on the phones keeps working. Add tests beside the existing ones.
- Keep song names out of the drive log and the database, as now: Spotify's terms don't allow storing them.
- The road's length is the time left. If the songs run past the arrival, the last one simply reaches the tower.
- With no favourites, there's no "last song" label. With no estimate yet, show the bare road.
- Leave out a label that would cover the road, the car or another label.
- The `road()` function in `drawings.mjs` turns the curve into stretches. `strip(from, to, part)` returns an SVG path for part of the way, from 0 to 1, so it can be reused almost as it is.
- The status is polled every 15 s. Redraw then, not on every frame.

In Tape, the same facts fill the card under the cassette, and the two reels change size as the trip goes on.

### Arriving

- With the ending `arrive`, the text is "The music stops when this song ends." With `continue`, leave that line and "Keep playing" out.
- **Keep playing** sets the ending to `continue`. Check one case first: in the last few seconds `step` in `djSteps.ts` has already set `pauseNext`, and then it pauses whatever the ending says. `setDjEnding` probably has to clear `pauseNext`.
- **Stop now** and **Stop music** need a decision from Jerry. Today, stopping only ends our song choices (`DELETE /drive/api/music`), and Spotify plays on. The new wording sounds like silence. Suggested: both also pause Spotify.

## 4. Tape and the picker

- The picker is two cards with a small picture of each theme. Tapping one changes the whole app at once.
- To a screen reader, the cards are radio buttons, like the arrival choices.
- The reels turn slowly while music plays, and the car hums. Neither moves if the phone is set to reduce motion.

## 5. Dark at night

Only the drive screen was drawn at night. Those colours are agreed:

| | Road | Tape |
|---|---|---|
| Background | `#170C1F` | `#0C1630` |
| Heading / second line | `#FFF1E6` / `#D9B9C6` | `#EEF2FC` / `#AFC0E6` |
| Panel | `#0D0611` | `#050A18` |
| Second button | `#5A3560` | `#2A3A66`, white text |

The landscape's night colours are `NIGHT` in `drawings.mjs`.

The sheets were **not** drawn at night. As a starting point, to show Jerry:

| | Road | Tape |
|---|---|---|
| Sheet | `#2A1730` | `#142145` |
| Text / second line | `#FFF1E6` / `#D9B9C6` | `#EEF2FC` / `#AFC0E6` |
| Fields, lines and small buttons | `#43203F` | `#24345F` |

## Finished when

- Every step works in both themes, by day and at night, on the S23 and the A52s.
- Changing theme mid-trip doesn't disturb the trip or the music, and the choice survives a restart.
- Losing the server, restarting mid-trip, sharing a place and a walk still work, as checked in Session 14.
- `npx tsc --noEmit` in `Apps/Android` and `npm run test:google` in `Apps/Web` both pass.
- `PROGRESS.md` has a new session, with every new file listed.

## Questions for Jerry, when each stage gets there

1. Is it OK to install the five packages? (Stage 1)
2. Should playlists load by themselves, or stay behind the button? (Stage 2)
3. Is a sheet behind the song panel the right place for the extra drive controls? (Stage 2)
4. Should "Stop music" and "Stop now" also pause Spotify? (Stage 3)
