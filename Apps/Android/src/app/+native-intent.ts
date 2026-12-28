// Routes incoming system links:
// - expo-sharing turns an Android "Share" into spotidrive://expo-sharing (on
//   cold start and when the app is already open), which goes to the Share screen.
// - Spotify returns from a login to spotidrive-login://callback?code=…&state=…
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    const [address, query = ""] = path.split("?");
    // Never log the query: after a Spotify login it holds a one-time code.
    if (__DEV__) console.log(`[native-intent] path=${address} initial=${initial}`);
    if (address.includes("expo-sharing")) return "/share";
    if (address.startsWith("spotidrive-login:")) return `/spotify-login?${query}`;
    return path;
  } catch {
    return "/";
  }
}
