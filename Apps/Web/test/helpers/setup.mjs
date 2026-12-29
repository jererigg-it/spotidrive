// Import this first, then load the code under test with `await import(...)`.
// Each test file gets its own empty data folder and made-up secrets, so tests
// never touch the real ones.
import { mkdtempSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after } from "node:test";
import "../../scripts/ts-paths.mjs";

export const dataDir = mkdtempSync(path.join(tmpdir(), "spotidrive-test-"));
process.env.DATA_DIR = dataDir;
process.env.TOKEN_KEY = "ab".repeat(32);

const DETAILS = `data:text/javascript,
  export const clientID = "test-client";
  export const clientSecret = "test-secret";
  export const redirectLink = "spotidrive-login://callback";`;
// Google can't be reached, so the code falls back on the last stored reading.
const NO_GOOGLE = `data:text/javascript,
  export async function getTrip() { throw new Error("no Google in tests"); }
  export async function googleToken() { return "test-token"; }
  export const stateName = (trip) => trip.state;`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/../secret/details") return { url: DETAILS, shortCircuit: true };
    if (specifier.endsWith("/navconnect") && context.parentURL?.includes("/src/app/")) {
      return { url: NO_GOOGLE, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

after(() => {
  globalThis.__spotidriveDb?.close();
  rmSync(dataDir, { recursive: true, force: true });
});
