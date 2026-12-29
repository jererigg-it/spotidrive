# SpotiDrive: handoff for social media

_State of the project on 21 December 2026. Written for whoever helps Jerry with socials, whether a person or an AI assistant. It assumes no knowledge of the code._

## The short version

SpotiDrive is an Android app that will queue music to fit your drive, so the last song ends about when you arrive.

- **Working:** live drive tracking through Google Maps, and Spotify search, playlists and queueing. Each half works on a real phone.
- **Built, but not proven on a real drive:** the part that joins them and picks songs to fit the time left. It has queued songs by itself with real Spotify, while parked. Don't claim it lands on arrival until a real drive shows it.
- **Who can use it:** only Jerry, for now. There is no download, no beta and no release date.

**Two decisions to make before opening any accounts:**

1. **Pick a new name.** Spotify's policy says an app's name shouldn't begin with "Spot", so "SpotiDrive" can't be the released name. Handles, logo and domain should wait for the final one.
2. **Decide what followers are being asked to do.** Spotify currently limits an app like this to its owner plus five users (details below). "Follow the build" is an honest ask today. "Sign up for the beta" isn't.

## What the app does today

| Feature | State |
|---|---|
| Start a trip by typing a destination | Works |
| Start a trip by sharing a place from Google Maps to the app | Works |
| Track the time left, live, during a drive | Works; proven on one real drive |
| Browse playlists and see their tracks | Works |
| Search for a song and add it to the queue | Works |
| See what's playing | Works |
| Reopen the app mid-drive without losing the trip | Written, not yet tested on a phone |
| Android Auto | Not possible for now: Google's trip tracking doesn't support it |
| **Choose songs to fit the drive** | **Built and simulated; not yet tested on a real drive** |
| iPhone | Not started |

The screens are plain test screens with raw technical output on them. They suit behind-the-scenes posts, not polished product shots.

## The first real drive

This is the strongest true story so far. On the evening of 19 December, Jerry drove a real route with the app tracking it:

- Google's estimate when he set off was about 10 minutes. The drive took about 9½.
- The app recorded 19 updates, roughly one a minute, down to zero on arrival.
- The first two attempts failed, because the trip wouldn't link with Android Auto connected. The third, on the phone alone, worked.
- While parked, the time left stayed the same but the arrival time kept sliding later. The song picker will therefore work from time left, not arrival time.

## What's safe to say

| Fine to say now | Don't say yet |
|---|---|
| "I'm building an app that fits your music to your drive" | "It fits your music to your drive" |
| "It tracked its first real drive" | "It works with Android Auto" |
| "It can search Spotify and queue songs" | "Available soon", or any launch date |
| "Follow along while I build it" | "Join the beta" or "Download now" |
| "Uses Google Maps and Spotify" | "Partnered with", "official" or "endorsed by" either company |

## Limits that affect the plan

**Spotify access.** These come from notes taken on 10 December 2026. Check the current pages before relying on them.

- The app is on Spotify's Personal tier: the owner plus up to five users.
- Opening it to the public needs the Business tier, which only accepts registered businesses that pass a verification check. Individuals can't apply.
- Controlling the queue needs Spotify Premium, so users will need it too.
- Spotify requires credit and a link back wherever its cover art is shown. The app doesn't have the Spotify logo in place yet.
- Data that comes from Spotify's API must not be put into AI tools. Don't paste the app's Spotify results, or screenshots of them, into an AI assistant.

Check Spotify's and Google's brand guidelines before using their logos, colours or screenshots in a post. That hasn't been done.

**Hosting.** The server runs on Jerry's own PC, over a private network. Separate users are built but not yet tested on phones. Other people using the app would still need proper hosting.

## Before posting a photo or video

- **Hide locations.** Maps screens and trip details can show home, work and regular routes. Use a public landmark for demos, and post drives after they're over.
- **Hide technical output.** Crop out web addresses, trip IDs, server addresses and terminal windows. Never show a Maps launch link or anything labelled token, secret or key.
- **Be careful with music.** Commercial songs in a video can be muted or taken down. Use a voiceover or music licensed for the platform.
- **Film safely.** Use a passenger or a fixed mount, and never show anyone using the phone while driving.

## Post ideas that are true today

1. **The idea:** "What if your playlist ended just as you parked?" Say clearly that it's being built.
2. **The first drive:** two failed attempts, then watching the countdown reach zero.
3. **A lesson learnt:** why arrival time is the wrong number to plan music around.
4. **Learning in public:** a software student who knows Java best, building a real app while learning TypeScript and React.
5. **Ask the audience:** "What should happen if you hit traffic: add a song, or let it run out?" The answers could shape the design.
6. **Name the app:** involve followers in choosing the new name.

Save the big reveal for when song fitting works on a real drive. That will be the first proper demo.

## What's coming next

In order, with no dates promised:

1. Test the newest app changes on the phone.
2. Secure the connection between the app and its server.
3. Design and build the song fitting.
4. Do a full drive with everything working together.

A public release also needs the new name, Spotify's approval for more users, proper hosting, finished screens and an up-to-date privacy policy.

## Questions for Jerry

- What's the new name?
- Which platforms, and will posts come from a personal account or one for the app?
- Is the aim an audience for a public launch, or a portfolio and learning story? A public launch depends on registering a business for Spotify's approval.
- Are your real name, face, school and city fine to share?

## For anyone opening the code

The repository is public, as part of Jerry's portfolio. The latest work is on the `dev-serious` branch. Keep real addresses, trip details and secrets out of it, notes included.

- `Apps/Android`: the phone app (Expo and React Native).
- `Apps/Web`: the server (Next.js), with a `google` half for trips and a `spotify` half for music.
- `PROGRESS.md`: the detailed development log. It's written for development, not as an introduction.
