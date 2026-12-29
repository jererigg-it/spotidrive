// Tape: the trip as a cassette. Tape winds from the left reel to the right one as
// the trip goes on, and the songs are written on the card underneath.
// The shapes come from docs/design/themes/drawings.mjs.
import { Animated, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { minutes } from "@/lib/minutes";
import type { Stretch } from "@/lib/songStretches";
import { useLoop } from "@/pictures/motion";
import type { Filled, PictureProps } from "@/pictures/RoadPicture";
import type { TapePaint } from "@/theme/themes";

const CASE = "#23262E";
const TAPE = "#4A2C22";
const EMPTY = 18; // a reel with no tape on it
const FULL = 44;

/** Sizes of the two reels when `done` of the trip is behind us. The tape's area stays the same. */
function reels(done: number) {
  const wound = FULL * FULL - EMPTY * EMPTY;
  const part = Math.max(0, Math.min(1, done));
  return { left: Math.sqrt(EMPTY * EMPTY + wound * (1 - part)), right: Math.sqrt(EMPTY * EMPTY + wound * part) };
}

type Props = PictureProps & {
  paint: TapePaint;
  handwriting: string;
  lettering: string;
  /** What's written on the cassette: where they're going. */
  label: string;
  /** How much of the trip is done, from 0 to 1. */
  done: number;
};

export function TapePicture({ paint, handwriting, lettering, scene, width, top, bottom, songs = [], moving = false, label, done }: Props) {
  const driving = scene === "driving";
  const rows = driving ? cardRows(songs) : [];
  // The deck is 366 high, and the cassette with its card depends on the songs.
  const tall = driving ? 232 + (rows.length ? 16 + 14 + rows.length * 54 + 10 : 0) : 366;
  const room = bottom - top;
  const scale = Math.max(0.45, Math.min(width / 412, (room - 24) / tall));
  const y = top + (room - tall * scale) / 2;
  const { left, right } = reels(scene === "arrived" ? 1 : scene === "driving" ? done : 0);
  const cassette = <Cassette {...{ paint, handwriting, label, left, right, moving, scale }} />;

  if (!driving) {
    return (
      <View style={[place(396 * scale, width), { top: y }]}>
        <Svg width={396 * scale} height={366 * scale} viewBox="0 0 396 366" style={StyleSheet.absoluteFill}>
          <Rect width={396} height={366} rx={26} fill={paint.deckShade} />
          <Rect width={396} height={359} rx={26} fill={paint.deckEdge} />
          <Rect x={8} y={8} width={380} height={343} rx={20} fill={paint.deck} />
          <Path d="M112 326h172" stroke={paint.deckEdge} strokeWidth={7} strokeLinecap="round" />
          <Path d="M142 22h112" stroke={paint.deckEdge} strokeWidth={5} strokeLinecap="round" />
        </Svg>
        <View style={{ marginTop: 58 * scale, marginLeft: 16 * scale }}>{cassette}</View>
      </View>
    );
  }
  return (
    <View style={[place(364 * scale, width), { top: y }]}>
      {cassette}
      {rows.length > 0 && (
        <View style={{ marginTop: 16 * scale, borderRadius: 6 * scale, overflow: "hidden", paddingBottom: 10 * scale, backgroundColor: paint.card }}>
          <View style={{ height: 14 * scale, backgroundColor: "#FF6A21" }} />
          {rows.map((row) => {
            const color = row.open ? paint.cardSoft : paint.cardText;
            return (
              <View
                key={row.line}
                style={{
                  height: 54 * scale,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12 * scale,
                  paddingHorizontal: 16 * scale,
                  borderBottomWidth: 2 * scale,
                  borderBottomColor: paint.cardLine,
                }}
              >
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  style={{ flex: 1, color, fontFamily: handwriting, fontSize: 27 * scale, lineHeight: 42 * scale, paddingTop: 5 * scale }}
                >
                  {row.title}
                </Text>
                <Text allowFontScaling={false} style={{ color, fontFamily: lettering, fontSize: 17 * scale }}>
                  {row.line}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const place = (wide: number, screen: number) => ({ position: "absolute", left: (screen - wide) / 2, width: wide }) as const;

function cardRows(songs: Stretch[]) {
  const last = songs.filter((song) => song.kind === "favourite").at(-1);
  return songs.flatMap((song) => {
    if (song.kind === "next") return [{ title: song.name ?? "", line: "next", open: false }];
    if (song.kind === "choosing") return [{ title: "Still choosing", line: minutes(song.ms), open: true }];
    return song === last ? [{ title: song.name ?? "", line: "last song", open: false }] : [];
  });
}

type CassetteProps = {
  paint: TapePaint;
  handwriting: string;
  label: string;
  left: number;
  right: number;
  moving: boolean;
  scale: number;
};

function Cassette({ paint, handwriting, label, left, right, moving, scale }: CassetteProps) {
  return (
    <View style={{ width: 364 * scale, height: 232 * scale }}>
      <Svg width={364 * scale} height={232 * scale} viewBox="0 0 364 232" style={StyleSheet.absoluteFill}>
        <Defs>
          <ClipPath id="window">
            <Rect x={70} y={96} width={224} height={64} rx={32} />
          </ClipPath>
        </Defs>
        <Rect y={6} width={364} height={226} rx={16} fill="#142E68" opacity={0.6} />
        <Rect width={364} height={226} rx={16} fill={CASE} />
        <Path d="M16 0h332a16 16 0 0 1 16 16v4a16 16 0 0 0-16-16H16A16 16 0 0 0 0 20v-4A16 16 0 0 1 16 0Z" fill="#4A4F5C" />
        <Rect x={18} y={18} width={328} height={164} rx={10} fill={paint.paper} />
        <Path d="M18 84h328v14H18z" fill="#FF6A21" />
        <Path d="M18 98h328v8H18z" fill="#FFB08A" />
        <Path d="M18 158h328v14a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10z" fill="#DDE1E6" />
        <Rect x={66} y={92} width={232} height={72} rx={36} fill={CASE} />
        <G clipPath="url(#window)">
          <Rect x={70} y={96} width={224} height={64} fill="#565B68" />
          <Reel x={118} size={left} />
          <Reel x={246} size={right} />
        </G>
        <Path d="M78 226l12-36h184l12 36z" fill="#30343E" />
        <Circle cx={118} cy={210} r={6} fill="#14161B" />
        <Circle cx={246} cy={210} r={6} fill="#14161B" />
        <Circle cx={16} cy={210} r={4.5} fill="#5B606D" />
        <Circle cx={348} cy={210} r={4.5} fill="#5B606D" />
      </Svg>
      <Hub x={118} moving={moving} scale={scale} />
      <Hub x={246} moving={moving} scale={scale} />
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.55}
        style={{
          position: "absolute",
          left: 34 * scale,
          right: 34 * scale,
          top: 22 * scale,
          height: 62 * scale,
          textAlignVertical: "center",
          color: paint.pen,
          fontFamily: handwriting,
          fontSize: 36 * scale,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function Reel({ x, size }: { x: number; size: number }) {
  return (
    <>
      <Circle cx={x} cy={128} r={size} fill={TAPE} />
      <Circle cx={x} cy={128} r={size - 3} fill="none" stroke="#5E3A2D" strokeWidth={1.5} />
      <Circle cx={x} cy={128} r={(size + 16) / 2} fill="none" stroke="#5E3A2D" strokeWidth={1} />
    </>
  );
}

/** The white middle of a reel. It's a layer of its own, so it can turn. */
function Hub({ x, moving, scale }: { x: number; moving: boolean; scale: number }) {
  const turn = useLoop(moving, 5000).interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-360deg"] });
  const size = 34 * scale;
  return (
    <Animated.View style={{ position: "absolute", left: x * scale - size / 2, top: 128 * scale - size / 2, transform: [{ rotate: turn }] }}>
      <Svg width={size} height={size} viewBox="-17 -17 34 34">
        <Circle r={17} fill="#FFFFFF" />
        <Circle r={10} fill="#1C1E24" />
        <Path d="M-2.5-13h5v6h-5zM-2.5 7h5v6h-5zM7-2.5h6v5H7zM-13-2.5h6v5h-6z" fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
}

// ---- The strip above the playlists and songs ---------------------------------

export function TapeBand({ paint, width, filled }: { paint: TapePaint; width: number; filled: Filled | null }) {
  let at = 0;
  const box = (share: number) => {
    const from = 56 + at * 300 + (at > 0 ? 1.5 : 0);
    at = Math.min(1, at + share);
    const to = 56 + at * 300;
    return to > from ? `M${from.toFixed(1)} 177H${to.toFixed(1)}V201H${from.toFixed(1)}Z` : "";
  };
  return (
    <Svg width={width} height={(width / 412) * 290} viewBox="0 0 412 290">
      <Rect x={24} y={4} width={364} height={214} rx={20} fill={paint.deck} />
      <Path d="M44 116 40 176M341 92 373 180" stroke={TAPE} strokeWidth={5} />
      <BigReel x={108} size={72} />
      <BigReel x={312} size={30} />
      <Rect x={40} y={172} width={332} height={34} rx={4} fill={CASE} />
      {filled ? (
        <>
          <Path d={box(filled.chosen)} fill="#F3D9C6" />
          <Path d={box(filled.shuffled)} fill="#8A5A45" />
          {filled.favourites.map((share, i) => <Path key={i} d={box(share)} fill="#FF6A21" />)}
        </>
      ) : (
        <Path d="M46 177h320v24H46z" fill="#6A4637" />
      )}
      {[42, 370].map((x) => (
        <G key={x}>
          <Circle cx={x} cy={189} r={13} fill="#DDE1E6" />
          <Circle cx={x} cy={189} r={5} fill={CASE} />
        </G>
      ))}
    </Svg>
  );
}

function BigReel({ x, size }: { x: number; size: number }) {
  return (
    <G transform={`translate(${x} 92)`}>
      <Circle r={size} fill={TAPE} />
      {[0.86, 0.7, 0.55].filter((k) => size * k > 30).map((k) => <Circle key={k} r={size * k} fill="none" stroke="#63402F" strokeWidth={1.5} />)}
      <Circle r={26} fill="#FFFFFF" />
      <Circle r={15} fill="#1C1E24" />
      <Path d="M-4-20h8v10h-8zM-4 10h8v10h-8zM10-4h10v8H10zM-20-4h10v8h-10z" fill="#FFFFFF" />
    </G>
  );
}
