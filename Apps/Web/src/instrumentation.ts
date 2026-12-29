// Runs once when the Next.js server starts (see node_modules/next/dist/docs/
// 01-app/02-guides/instrumentation.md).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Refuse to start without the key that protects Spotify logins.
  const { key } = await import("./app/account/util/vault");
  key();
  // Resume background polling for Navigation Connect trips that were still
  // active when the server last stopped. Not awaited: register() must finish
  // before the server accepts requests, and Google calls can be slow.
  const { resumeActivePolls } = await import("./app/google/util/poller");
  resumeActivePolls().catch((e) => console.error("[poller] resume failed", e));
}
