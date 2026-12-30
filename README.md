# Placeholder

**Music that ends when your trip does.** Placeholder is an Android app that follows your drive, walk, bike ride or bus journey and queues songs from a Spotify playlist, so the last one finishes about when you arrive.

_In development, with no public release yet. "Placeholder" is a temporary name until a final one is chosen. The project was called SpotiDrive before, and the repository and parts of the code still use that name._

![Four screens of the app in the Road theme: choosing a place, choosing music, the drive with its songs along the road, and arriving](docs/images/road.png)

_Screenshots from the app, with made-up songs._

## How it works

1. You pick a destination in the app, or share a place to it from Google Maps.
2. Google Maps does the navigating, while the server follows how much of the drive is left.
3. You pick a playlist: shuffle it, play it in order, or choose songs, and star any favourites you want to arrive to. Shortly before each song ends, the server chooses the next one and adds it to your Spotify queue.
4. Near the end of the trip, it picks songs whose lengths add up to the time left.
5. When you arrive, the song that's playing finishes and the music stops. You can also choose to keep it going.

On the way, you can add a song, which plays after any that's already queued, or stop the music. The rest of the trip is planned around what you add.

```mermaid
flowchart LR
  App["Android app"] -->|start trip, pick playlist| Server["Next.js server"]
  App -->|opens| Maps["Google Maps"]
  Maps -->|drive progress| Google["Navigation Connect API"]
  Google -->|time left| Server
  App -->|location, when not driving| Server
  Server <-->|time left from here| Routes["Google Routes API"]
  Server -->|queue, pause| Spotify["Spotify Web API"]
```

The app is only a remote control. The server keeps the trip and the music going, so on a drive nothing is lost when Android closes the app, and the phone does no work for it while Maps is in front. On other trips, the phone only sends its location.

## Two themes, one trip

The picture on the screen is the trip itself. It shows the song that's playing, the next one, the time still to be filled, and the favourites waiting at the end.

- **Road** paints the songs along the road to your destination.
- **Tape** writes them on a cassette's card, and the tape winds from one reel to the other as you go.

Both have a night version that can follow the phone's dark mode.

![Four screens of the app in the Tape theme, the last one at night](docs/images/tape.png)

In Road, each way to travel has its own avatar, which moves while music plays:

![A car, a stick man, a cyclist and a bus on the road](docs/images/ways-to-travel.png)

Both themes draw the same list of songs, from [`songStretches.ts`](Apps/Android/src/lib/songStretches.ts). The pictures are drawn in code as SVG, so they fit any screen. Tests check that the text in each theme has enough contrast to read, and that labels never cover the road or each other.

## Walking, cycling and transit

Google's Navigation Connect only reports on driving. For the other three, the phone sends its location to the server during the trip, and the server asks Google's Routes API for the time left about once a minute.

- **Buses and trains need more care.** Asking for a route from a moving bus gets "get off and wait for the next one", so the server keeps to the timetable of the ride you're on. It moves the arrival back if the bus is running late, and plans again if you miss it.
- **Losing signal is fine.** The time left keeps counting down until the phone is heard from again.
- **Your location isn't saved.** The server only holds it in memory. The app asks for location "while using the app", and shows a notification while it's shared.

The logic is in [`routePlan.ts`](Apps/Web/src/app/google/util/routePlan.ts) (reading a route) and [`liveTrip.ts`](Apps/Web/src/app/google/util/liveTrip.ts) (following it).

## Choosing the songs

Spotify's API can add a song to the queue but not remove one. If traffic changes, a queue filled at the start of the drive can't be corrected, so the app works like this:

- **It queues one song at a time,** using the newest time estimate for each choice.
- **It keeps favourites for the end.** Their length is set aside, and shuffled songs fill the time before them. If the drive gets longer, it adds a song before the last favourite; if it gets shorter, it plays as many favourites as can start in time.
- **It gets exact near the end.** With about two or three songs left to fill, it compares every combination of up to three songs and queues the first song of the best one.
- **A song should still be playing when you arrive.** Songs you chose play if they start before then, however late they end. Shuffled songs are picked to end about 30 seconds after. If the estimate runs out before you're there, it adds another song.
- **It allows for crossfade.** Spotify doesn't tell apps about that setting, so the server learns it by measuring how much the last few songs overlapped.

In 500 simulated 30-minute drives, shuffled music always ended after arriving, usually by 20 to 40 seconds, as long as the time estimate was right. Replaying the timings of a real drive, where the estimate ran long, it ended a little over a minute late.

The logic is in [`songPicker.ts`](Apps/Web/src/app/drive/util/songPicker.ts) (which song) and [`djSteps.ts`](Apps/Web/src/app/drive/util/djSteps.ts) (when to queue, wait or pause).

## More than one user

Each person has their own trips, Spotify login and music, all on one server. There are no passwords: a new user gets an invite code that works once, and the app swaps it for a personal key kept in the phone's secure storage.

The server stores only hashes of codes and keys, and encrypts the Spotify logins. The tests in [`separateUsers.test.mjs`](Apps/Web/test/separateUsers.test.mjs) check that two users can't reach each other's data.

## Built with

- **App:** TypeScript, React Native, Expo, and SVG for the pictures
- **Server:** TypeScript, Next.js route handlers, SQLite
- **APIs:** Google Navigation Connect and Routes, Spotify Web API
- **Tests:** Node's built-in test runner, with a pretend Spotify, Google and clock to run whole drives in milliseconds

## Project layout

| Folder | What's in it |
|---|---|
| [`Apps/Android/src/app`](Apps/Android/src/app) | The phone app's screens |
| [`Apps/Android/src/pictures`](Apps/Android/src/pictures) | The road, the cassette and the avatars |
| [`Apps/Android/src/theme`](Apps/Android/src/theme) | The themes' colours and fonts |
| [`Apps/Web/src/app/account`](Apps/Web/src/app/account) | Users, invite codes and the database |
| [`Apps/Web/src/app/google`](Apps/Web/src/app/google) | Creating and following trips |
| [`Apps/Web/src/app/spotify`](Apps/Web/src/app/spotify) | Spotify login, playlists, search and playback |
| [`Apps/Web/src/app/drive`](Apps/Web/src/app/drive) | Matching the music to the drive |
| [`docs`](docs) | Designs, plans and the privacy policy |
| [`PROGRESS.md`](PROGRESS.md) | Development log |

## Running it

You need Node 24, an Android development setup, Spotify Premium, and your own Spotify and Google Cloud credentials. Google also has to approve an app before it can use Navigation Connect.

1. Copy `.env.example` to `.env.local` in both `Apps/Web` and `Apps/Android`, and fill them in. Add `spotidrive-login://callback` to the redirect URIs in your Spotify dashboard.
2. Create `Apps/Web/secret/details.ts`, which Git ignores:

   ```ts
   export const clientID = process.env.SPOTIFY_CLIENT_ID!;
   export const clientSecret = process.env.SPOTIFY_CLIENT_SECRET!;
   export const redirectLink = process.env.SPOTIFY_REDIRECT_URI!;
   ```

3. Run `npm install` in both folders.
4. Start the server from `Apps/Web`: `npx next dev -H 0.0.0.0 -p 3000`
5. Install the app from `Apps/Android`: `npx expo run:android`
6. Create your user from `Apps/Web`: `npm run users -- add YourName`. Enter the code it prints in the app, then connect Spotify.

After that, `npx expo start --dev-client` is enough unless something native changes. Adding `--no-dev --minify` makes the app faster, which helps on older phones.

Run the tests from `Apps/Web` with `npm run test:google`.

To put the server online for testers, run a production build (never `next dev`) and give it an HTTPS address. Tailscale Funnel does that for a server on your own machine:

```
npx next build
npx next start -p 3000
tailscale funnel --bg 3000
```

## About the project

I'm Jerry, a software development student at SAIT. Placeholder is how I'm learning TypeScript, React and Next.js, coming from Java.

I came up with the idea, make the product decisions, test it on real drives, and wrote much of the Spotify side. I build it with Claude, an AI coding assistant, which writes a lot of the code and explains it as we go.

Placeholder isn't affiliated with or endorsed by Spotify or Google.
