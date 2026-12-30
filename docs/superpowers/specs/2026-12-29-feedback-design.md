# Feedback in Settings

_Agreed with Jerry on 29 Dec 2026. Small enough that the build steps are here too, instead of in a separate plan._

## Why

Beta testers need a way to say what went wrong, or what they'd change, from inside the app. Each message should carry enough detail to act on. There are at most five testers, so it stays simple.

## Approaches

- **Saved on our server (Jerry's choice):** testers type and tap Send without leaving the app. Jerry has to go and look, and it can't be sent while the server is down.
- **By email:** reaches Jerry's inbox and allows replies, but opens the tester's email app, shows their address, and is easier to abandon halfway.

## What it does

A "Feedback" row in Settings, above "Privacy policy", opens in place like the others:

- one box ("What happened, or what would you change?"), up to 2,000 characters
- a line saying what's sent with it: name, time, app version, phone model
- **Send feedback**, which can't be pressed while the box is empty

Rules:

- After sending: "Thanks, sent." and an empty box.
- If it fails, the text stays and the contact email from the privacy policy is shown. Closing the row, or opening another one, keeps the text too.
- The server decides whose feedback it is from the phone's key, never from what the app sends.
- Jerry reads it on the server with `npm run users -- feedback [name]`, newest first.
- Removing a tester deletes their feedback.
- The privacy policy says so before testers use it.

**Not included:** screenshots, categories, ratings, alerts, replies in the app.

## Watch for

- Only spaces: refused.
- Emoji, quotes and several lines: kept exactly.
- An app version or phone model that's missing or odd: the message is still saved.
- Control characters in a message: never reach Jerry's terminal, where they could change what it shows.
- A server database from before this change: gets the new table by itself.

## Build steps

- [x] **Server:** a `feedback` table in `db.ts`; `account/util/feedback.ts` with `readFeedback(body)`, `saveFeedback(userId, feedback, now?)` and `listFeedback(userId?)`; `POST /account/api/feedback`. Tests: `test/feedback.test.mjs`.
- [x] **Command:** `feedback [name]` in `scripts/users.mjs`. Tests: `test/usersScript.test.mjs`.
- [x] **App:** `account.sendFeedback` in `lib/api.ts` and the row in `app/settings.tsx`.
- [x] **Policy:** the date, "From you", "Records the server keeps" and "How the data is used".
- [x] **Checks:** all tests, type checks, lint, and a real request to a running copy of the server with a throwaway database.

The server has to be updated before the phones.
