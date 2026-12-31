// Who this phone is signed in as and which server it talks to, shared by all
// screens. Kept in the phone's secure storage, so it survives restarts.
import * as SecureStore from "expo-secure-store";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { account, errorText, onSignedOut, setPhoneKey } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";

/** Suggested on the join screen (EXPO_PUBLIC_API_URL in Apps/Android/.env.local). */
export const DEFAULT_URL = process.env.EXPO_PUBLIC_API_URL ?? "";

const STORED_AS = "session";

type Session = { baseUrl: string; key: string; name: string };

type Settings = {
  /** Null when signed out: only the join screen shows then. */
  name: string | null;
  baseUrl: string;
  /** Moves this phone to another address of the same server. */
  setBaseUrl: (url: string) => void;
  /** Swaps an invite code for this phone's key. Returns what went wrong, or null. */
  join: (url: string, code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Whether this user has connected Spotify. Null = not known yet. */
  spotifyConnected: boolean | null;
  setSpotifyConnected: (connected: boolean) => void;
};

const SettingsContext = createContext<Settings | null>(null);

/** "example.com/" -> "https://example.com" */
function tidyUrl(url: string) {
  const trimmed = url.trim().replace(/\/+$/, "");
  return !trimmed || trimmed.includes("://") ? trimmed : `https://${trimmed}`;
}

export async function loadSession(): Promise<Session | null> {
  try {
    const text = await SecureStore.getItemAsync(STORED_AS);
    return text ? (JSON.parse(text) as Session) : null;
  } catch {
    return null; // unreadable: joining again fixes it
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  // undefined = still reading the storage
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  const [spotifyConnected, setSpotifyConnected] = useState<boolean | null>(null);

  function apply(next: Session | null) {
    if (!next) setSpotifyConnected(null); // the next user may differ
    setPhoneKey(next?.key ?? null, next?.baseUrl); // before the screens that need it appear
    setSession(next);
  }

  async function change(next: Session | null) {
    apply(next);
    if (next) await SecureStore.setItemAsync(STORED_AS, JSON.stringify(next));
    else await SecureStore.deleteItemAsync(STORED_AS);
  }

  useEffect(() => {
    void loadSession().then(apply);
    // The server no longer knows this phone (signed out or removed there).
    return onSignedOut(() => void change(null));
  }, []);

  if (session === undefined) return null;

  const settings: Settings = {
    name: session?.name ?? null,
    baseUrl: session?.baseUrl ?? DEFAULT_URL,
    setBaseUrl(url) {
      if (session) void change({ ...session, baseUrl: tidyUrl(url) });
    },
    async join(url, code) {
      const baseUrl = tidyUrl(url);
      const res = await account.join(baseUrl, code);
      if (res.status === 0) return `Can't reach the server at ${baseUrl}. Check the address and your internet connection.`;
      if (!res.ok || !res.body || typeof res.body !== "object") return errorText(res);
      await change({ baseUrl, ...res.body });
      return null;
    },
    async signOut() {
      if (session) await account.signOut(session.baseUrl); // even if this fails, forget the key
      await change(null);
    },
    spotifyConnected,
    setSpotifyConnected,
  };
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}

/**
 * Asks the server whether Spotify is connected, each time the screen is shown.
 * Returns whether the server answered; null until it's known.
 */
export function useSpotifyCheck(): boolean | null {
  const [answered, setAnswered] = useState<boolean | null>(null);
  const { baseUrl, setSpotifyConnected } = useSettings();
  usePolling(async () => {
    const res = await account.me(baseUrl);
    setAnswered(res.ok);
    if (res.ok && res.body && typeof res.body === "object") setSpotifyConnected(res.body.spotify);
  }, null);
  return answered;
}
