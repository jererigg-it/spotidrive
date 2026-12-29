// The themes, as plain data. No React here, so the tests in Apps/Web can read it.
// Colours are named by what they're for, so a screen never mentions a real colour.
// They come from docs/superpowers/specs/2026-12-29-themes-design.md.

type Colors = {
  /** Behind everything, with the big heading and the line under it. */
  background: string;
  heading: string;
  headingSoft: string;
  /** The big "Where to?" box, straight on the background. */
  place: string;
  placeText: string;
  /** Travel modes, and the small square buttons beside a heading. */
  mode: string;
  modeText: string;
  modeChosen: string;
  modeChosenText: string;
  /** Fixed to the bottom of the screen. */
  panel: string;
  panelText: string;
  panelSoft: string;
  /** The main button, and the second one on a panel. */
  button: string;
  buttonText: string;
  second: string;
  secondText: string;
  /** Holds lists and forms, with its text and second line. */
  sheet: string;
  text: string;
  soft: string;
  /** Boxes to type in and small buttons, on a sheet. */
  field: string;
  line: string;
  /** The chosen option on a sheet. */
  chosen: string;
  chosenText: string;
  star: string;
  starOutline: string;
  /** The outline of a star that isn't chosen, and a switch that's off. */
  off: string;
  added: string;
  warn: string;
  /** Dims the screen behind a sheet that slides up. */
  backdrop: string;
};

export type RoadPaint = {
  kind: "road";
  far: string;
  farShade: string;
  mid: string;
  midShade: string;
  land: string;
  landShade: string;
  landLight: string;
  road: string;
  dash: string;
  /** Stretches of road: the song on now, the next one, and the favourites. */
  now: string;
  next: string;
  favourite: string;
  /** Labels beside the road, all with dark text. */
  nextLabel: string;
  choosingLabel: string;
  labelText: string;
  /** The tower's light at night. */
  glow: boolean;
};

export type TapePaint = {
  kind: "tape";
  /** The deck the cassette sits in. */
  deck: string;
  deckEdge: string;
  deckShade: string;
  paper: string;
  pen: string;
  /** The list of songs under the cassette. */
  card: string;
  cardText: string;
  cardSoft: string;
  cardLine: string;
};

export type Theme = {
  /** The clock and battery icons at the top of the phone. */
  statusBar: "dark" | "light";
  colors: Colors;
  picture: RoadPaint | TapePaint;
  /** How round the corners are. */
  radius: { button: number; mode: number; field: number; small: number; square: number; sheet: number };
  /** Lettering. On Android a font's name is its file name (see app.json). */
  fonts: { heading: string; bold: string; semi: string; regular: string; hand: string };
  /** Tape's headings are wider, so they're drawn smaller. */
  headingScale: number;
};

const roadRadius = { button: 20, mode: 18, field: 14, small: 14, square: 16, sheet: 32 };
const roadFonts = {
  heading: "Lexend_800ExtraBold",
  bold: "Lexend_800ExtraBold",
  semi: "Lexend_600SemiBold",
  regular: "Lexend_400Regular",
  hand: "Kalam_700Bold",
};

const road: Theme = {
  statusBar: "dark",
  colors: {
    background: "#FFC9A6",
    heading: "#331538",
    headingSoft: "#6E3344",
    place: "#FFFFFF",
    placeText: "#331538",
    mode: "#FFE3D0",
    modeText: "#331538",
    modeChosen: "#331538",
    modeChosenText: "#FFFFFF",
    panel: "#331538",
    panelText: "#FFFFFF",
    panelSoft: "#E7CFE0",
    button: "#FFD02E",
    buttonText: "#331538",
    second: "#5A3560",
    secondText: "#FFFFFF",
    sheet: "#FFF6EF",
    text: "#331538",
    soft: "#6E3344",
    field: "#FFE0CC",
    line: "#FFE0CC",
    chosen: "#331538",
    chosenText: "#FFFFFF",
    star: "#FFC400",
    starOutline: "#8A5A00",
    off: "#7D7388",
    added: "#0E6F6A",
    warn: "#A3400A",
    backdrop: "rgba(16,8,24,0.6)",
  },
  picture: {
    kind: "road",
    far: "#FF9F7E",
    farShade: "#F78568",
    mid: "#FF7B5C",
    midShade: "#EC6248",
    land: "#F4573E",
    landShade: "#DB4333",
    landLight: "#FF7559",
    road: "#331538",
    dash: "#8A5E8C",
    now: "#FFFFFF",
    next: "#FFB3C4",
    favourite: "#FFD02E",
    nextLabel: "#FFD9E1",
    choosingLabel: "#F1DFF0",
    labelText: "#331538",
    glow: false,
  },
  radius: roadRadius,
  fonts: roadFonts,
  headingScale: 1,
};

const roadNight: Theme = {
  statusBar: "light",
  colors: {
    background: "#170C1F",
    heading: "#FFF1E6",
    headingSoft: "#D9B9C6",
    place: "#2A1730",
    placeText: "#FFF1E6",
    mode: "#43203F",
    modeText: "#FFF1E6",
    modeChosen: "#FFD02E",
    modeChosenText: "#331538",
    panel: "#0D0611",
    panelText: "#FFFFFF",
    panelSoft: "#D9B9C6",
    button: "#FFD02E",
    buttonText: "#331538",
    second: "#5A3560",
    secondText: "#FFFFFF",
    sheet: "#2A1730",
    text: "#FFF1E6",
    soft: "#D9B9C6",
    field: "#43203F",
    line: "#43203F",
    chosen: "#FFD02E",
    chosenText: "#331538",
    star: "#FFC400",
    starOutline: "#FFC400",
    off: "#9C8AA3",
    added: "#6FD6CF",
    warn: "#FFB27A",
    backdrop: "rgba(0,0,0,0.6)",
  },
  picture: {
    kind: "road",
    far: "#2C1734",
    farShade: "#24122B",
    mid: "#381C3C",
    midShade: "#2E1633",
    land: "#43203F",
    landShade: "#381A36",
    landLight: "#522A4C",
    road: "#0D0611",
    dash: "#75527A",
    now: "#FFFFFF",
    next: "#FF9DB4",
    favourite: "#FFD02E",
    nextLabel: "#FFD9E1",
    choosingLabel: "#F1DFF0",
    labelText: "#331538",
    glow: true,
  },
  radius: roadRadius,
  fonts: roadFonts,
  headingScale: 1,
};

const tapeRadius = { button: 12, mode: 10, field: 12, small: 6, square: 12, sheet: 24 };
const tapeFonts = {
  heading: "ArchivoExpanded-Black",
  bold: "Archivo_800ExtraBold",
  semi: "Archivo_600SemiBold",
  regular: "Archivo_400Regular",
  hand: "Kalam_700Bold",
};

const tape: Theme = {
  statusBar: "light",
  colors: {
    background: "#2B57B0",
    heading: "#FFFFFF",
    headingSoft: "#D5E0F8",
    place: "#FFFFFF",
    placeText: "#1B2A6B",
    mode: "#DDE1E6",
    modeText: "#1C1E24",
    modeChosen: "#FF6A21",
    modeChosenText: "#1C1E24",
    panel: "#142A5C",
    panelText: "#FFFFFF",
    panelSoft: "#D5E0F8",
    button: "#FF6A21",
    buttonText: "#1C1E24",
    second: "#DDE1E6",
    secondText: "#1C1E24",
    sheet: "#F5F6F7",
    text: "#16224F",
    soft: "#4B5570",
    field: "#DDE3F0",
    line: "#D3D9E8",
    chosen: "#1E4190",
    chosenText: "#FFFFFF",
    star: "#FF6A21",
    starOutline: "#B8430B",
    off: "#7D7388",
    added: "#0F6B4F",
    warn: "#A3400A",
    backdrop: "rgba(16,8,24,0.6)",
  },
  picture: {
    kind: "tape",
    deck: "#152E66",
    deckEdge: "#1E4190",
    deckShade: "#17336F",
    paper: "#F5F6F7",
    pen: "#1B2A6B",
    card: "#F5F6F7",
    cardText: "#1B2A6B",
    cardSoft: "#4B5570",
    cardLine: "#C5CCE0",
  },
  radius: tapeRadius,
  fonts: tapeFonts,
  headingScale: 0.8,
};

const tapeNight: Theme = {
  statusBar: "light",
  colors: {
    background: "#0C1630",
    heading: "#EEF2FC",
    headingSoft: "#AFC0E6",
    place: "#142145",
    placeText: "#EEF2FC",
    mode: "#24345F",
    modeText: "#EEF2FC",
    modeChosen: "#FF6A21",
    modeChosenText: "#1C1E24",
    panel: "#050A18",
    panelText: "#FFFFFF",
    panelSoft: "#AFC0E6",
    button: "#FF6A21",
    buttonText: "#1C1E24",
    second: "#2A3A66",
    secondText: "#FFFFFF",
    sheet: "#142145",
    text: "#EEF2FC",
    soft: "#AFC0E6",
    field: "#24345F",
    line: "#24345F",
    chosen: "#FF6A21",
    chosenText: "#1C1E24",
    star: "#FF6A21",
    starOutline: "#FF6A21",
    off: "#8290B5",
    added: "#6FDBB0",
    warn: "#FFB27A",
    backdrop: "rgba(0,0,0,0.6)",
  },
  picture: {
    kind: "tape",
    deck: "#101D40",
    deckEdge: "#1A2C5C",
    deckShade: "#080F22",
    paper: "#AEB6C6",
    pen: "#1B2A6B",
    card: "#1A2849",
    cardText: "#E3EAFB",
    cardSoft: "#AFC0E6",
    cardLine: "#33456F",
  },
  radius: tapeRadius,
  fonts: tapeFonts,
  headingScale: 0.8,
};

export type ThemeName = "road" | "tape";
export const themes: Record<ThemeName, { day: Theme; night: Theme }> = {
  road: { day: road, night: roadNight },
  tape: { day: tape, night: tapeNight },
};

export type ThemeChoice = {
  theme: ThemeName;
  /** Use the dark version whenever the phone is dark. */
  darkAtNight: boolean;
};

export function themeFor({ theme, darkAtNight }: ThemeChoice, phoneIsDark: boolean): Theme {
  return themes[theme][darkAtNight && phoneIsDark ? "night" : "day"];
}

/** Reads the saved choice. Anything missing or damaged gets the usual setting. */
export function readChoice(stored: string | null): ThemeChoice {
  let saved: Partial<Record<keyof ThemeChoice, unknown>> | null = null;
  try {
    saved = JSON.parse(stored ?? "null");
  } catch {
    // damaged: use the usual settings
  }
  return {
    theme: saved?.theme === "tape" ? "tape" : "road",
    darkAtNight: saved?.darkAtNight !== false,
  };
}
