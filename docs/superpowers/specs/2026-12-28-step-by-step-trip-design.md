# Step-by-step trip screen

Agreed with Jerry on 28 Dec 2026, from a mockup.

## Why

After the first real drive, the app worked but the steps before it felt cluttered. The Trip tab showed four steps at once, playlists were on another tab, and what happens on arrival was hidden behind a button. It should be clear enough for someone who didn't build it, before beta testers get it.

## What it does

The app shows one step at a time, worked out from the trip and the music:

1. **Where are you going?** Type a place and start in Maps. Sharing a place from Maps still works.
2. **What to play.** The time to fill, then the playlists. Tapping one opens the song choices (Shuffle, In order, Pick songs), as before.
3. **When you arrive.** Asked just before the music starts, with the last choice already selected.
4. **Driving.** Time left, what's playing, what's next, and the arrival choice, which can still be changed.

Maps stays before music, because Maps provides the time to fill.

## Decisions

- **Two arrival choices.** "Finish the song, then stop" (`arrive`, the default) and "Keep the music going" (`continue`). `pause` and `arrive-quick` are deleted. Anyone who had saved one of those gets the default.
- **No tabs.** The trip is the whole app, and Settings opens from a button at the top right.
- **Search & queue becomes "Add a song"** on the driving screen. The DJ waits for an added song, then plans the rest around it.
- The step isn't stored. It's worked out from the server's answers, so restarting the app mid-trip loses nothing.

## Not included

- The song choices screen keeps its look, except for the last step.
- Warning when Maps is already navigating somewhere else.
- Colours, logo and the app's name.

## Approaches

- **One step at a time (chosen):** clearest for a new user, but replaces the Trip and Spotify tabs.
- **Tidy the existing tabs:** quicker, but you'd still have to know which tab comes next.
