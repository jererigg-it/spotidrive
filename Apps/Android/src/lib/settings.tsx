// Backend base URL, shared by all screens.
// Default comes from EXPO_PUBLIC_API_URL (Apps/Android/.env.local); it can be
// changed at runtime on the Settings tab (not persisted across restarts).
import { createContext, useContext, useState, type ReactNode } from "react";

const DEFAULT_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://192.168.1.100:3000";

type Settings = { baseUrl: string; setBaseUrl: (url: string) => void };

const SettingsContext = createContext<Settings | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_URL);
  return (
    <SettingsContext.Provider value={{ baseUrl, setBaseUrl }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
