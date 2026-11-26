// Routes incoming system links. expo-sharing turns an Android "Share" into
// spotidrive://expo-sharing (on cold start and when the app is already open),
// which we send to the Share screen.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (__DEV__) console.log(`[native-intent] path=${path} initial=${initial}`);
    if (path.includes("expo-sharing")) return "/share";
    return path;
  } catch {
    return "/";
  }
}
