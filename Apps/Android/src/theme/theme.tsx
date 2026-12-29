// Gives every screen the current theme, and remembers which one was chosen.
// Kept apart from the sign-in, so signing out doesn't reset it.
import * as SecureStore from "expo-secure-store";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { readChoice, themeFor, type Theme, type ThemeChoice } from "@/theme/themes";

const STORED_AS = "theme";

type Themed = {
  theme: Theme;
  choice: ThemeChoice;
  /** Changes the whole app at once, and remembers it. */
  choose: (change: Partial<ThemeChoice>) => void;
};

const ThemeContext = createContext<Themed | null>(null);

function savedChoice(): ThemeChoice {
  try {
    // Read before anything is drawn, so the wrong theme never flashes up.
    return readChoice(SecureStore.getItem(STORED_AS));
  } catch {
    return readChoice(null); // the phone's storage can't be read
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(savedChoice);
  const theme = themeFor(choice, useColorScheme() === "dark");

  function choose(change: Partial<ThemeChoice>) {
    const next = { ...choice, ...change };
    setChoice(next);
    // If this fails, the theme still changes. It just isn't remembered.
    SecureStore.setItemAsync(STORED_AS, JSON.stringify(next)).catch(() => {});
  }

  return <ThemeContext.Provider value={{ theme, choice, choose }}>{children}</ThemeContext.Provider>;
}

function useThemed() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("Themes must be used inside ThemeProvider");
  return ctx;
}

/** The colours and corners to draw with. */
export function useTheme(): Theme {
  return useThemed().theme;
}

/** For Settings: what's chosen, and how to change it. */
export function useThemeChoice() {
  const { choice, choose } = useThemed();
  return { choice, choose };
}

/**
 * Styles that follow the theme. Give it a function that makes them; it returns a
 * hook. They're made once for each theme, then reused by every screen.
 */
export function themedStyles<T>(make: (theme: Theme) => T): () => T {
  const made = new Map<Theme, T>();
  return function useThemedStyles() {
    const theme = useTheme();
    let styles = made.get(theme);
    if (!styles) made.set(theme, (styles = make(theme)));
    return styles;
  };
}
