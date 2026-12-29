// Road: the trip as a road to a tower. Each song is a stretch of it.
// Drawn on a page 412 wide, then scaled to the phone. The shapes come from
// docs/design/themes/drawings.mjs.
import { memo, useMemo } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from "react-native-svg";
import type { Stretch } from "@/lib/songStretches";
import { minutes } from "@/lib/minutes";
import { useLoop } from "@/pictures/motion";
import { makeRoad, placeLabels, type Curve } from "@/pictures/roadShape";
import type { RoadPaint } from "@/theme/themes";

const WIDE = 412;
const MIDDLE = WIDE / 2; // where the road starts and the car sits

type Spot = [x: number, y: number, size: number];

/** The three landscapes, in the drawing's own units. */
type Scene = {
  curves: Curve[];
  near: number;
  far: number;
  /** Height of the furthest hills. */
  hills: number;
  /** The drawing's bottom panel starts here. */
  ground: number;
  tower: Spot;
  car: Spot;
  trees: Spot[];
  rocks: Spot[];
};

const SETTING_OFF: Scene = {
  curves: [
    [206, 800, 206, 740, 206, 690, 206, 650],
    [206, 650, 206, 575, 292, 600, 292, 545],
    [292, 545, 292, 490, 126, 522, 150, 462],
    [150, 462, 166, 430, 214, 436, 210, 418],
  ],
  near: 98,
  far: 12,
  hills: 300,
  ground: 719,
  tower: [212, 418, 0.62],
  car: [MIDDLE, 672, 1.04],
  trees: [[58, 500, 1], [84, 512, 0.8], [346, 470, 0.85], [372, 482, 1.05], [40, 668, 1.5]],
  rocks: [[352, 640, 1.3], [110, 604, 1]],
};

const DRIVING: Scene = {
  curves: [
    [206, 800, 206, 740, 206, 690, 206, 650],
    [206, 650, 206, 570, 306, 598, 306, 524],
    [306, 524, 306, 450, 80, 496, 92, 400],
    [92, 400, 104, 336, 262, 372, 264, 306],
  ],
  near: 86,
  far: 24,
  hills: 232,
  ground: 699,
  tower: [266, 308, 0.95],
  car: [MIDDLE, 664, 0.92],
  trees: [[44, 376, 0.7], [28, 392, 0.9], [388, 300, 0.6], [34, 610, 1.4]],
  rocks: [[52, 478, 1.1], [376, 640, 1.1]],
};

const ARRIVED: Scene = {
  curves: [[206, 830, 206, 720, 206, 620, 206, 512]],
  near: 150,
  far: 74,
  hills: 190,
  ground: 651,
  tower: [MIDDLE, 514, 2.5],
  car: [MIDDLE, 600, 1.4],
  trees: [[58, 440, 1.3], [92, 456, 1], [356, 560, 1.7], [322, 444, 0.9]],
  rocks: [[62, 612, 1.4]],
};

const SCENES = { "setting off": SETTING_OFF, driving: DRIVING, arrived: ARRIVED };

export type PictureProps = {
  scene: keyof typeof SCENES;
  /** The whole screen, and the part between the heading and the bottom panel. */
  width: number;
  height: number;
  top: number;
  bottom: number;
  songs?: Stretch[];
  /** Music is playing. */
  moving?: boolean;
};

export function RoadPicture({ paint, scene, width, height, top, bottom, songs = NO_SONGS, moving = false }: PictureProps & { paint: RoadPaint }) {
  const s = SCENES[scene];
  const scale = width / WIDE;
  const ground = bottom / scale;
  // Fit the hills between the heading and the panel. Only heights are squeezed or
  // stretched, so the car, tower and trees keep their shape.
  const peak = s.hills - 14;
  const squeeze = Math.max(0.5, Math.min(1.25, (ground - top / scale - 10) / (s.ground - peak)));
  const size = Math.min(1, Math.sqrt(squeeze));

  const drawing = useMemo(() => {
    const y = (v: number) => ground - (s.ground - v) * squeeze;
    const curves = s.curves.map((c) => c.map((v, i) => (i % 2 ? y(v) : v)) as Curve);
    const road = makeRoad(curves, s.near * size, s.far * size);
    // Songs start at the car's nose, not under it.
    let start = 0;
    while (start < 0.5 && road.at(start).y > y(s.car[1]) - 18 * size) start += 0.002;
    const along = (part: number) => start + part * (1 - start);
    const place = ([x, v, k]: Spot): Spot => [x, y(v), k * size];
    return { road, along, y, place };
  }, [s, ground, squeeze, size]);
  const { road, along, y, place } = drawing;

  const [carX, carY, carSize] = place(s.car);
  const [towerX, towerY, towerSize] = place(s.tower);
  const land = `translate(0 ${ground - s.ground * squeeze}) scale(1 ${squeeze})`;

  const labels = useMemo(() => {
    const favourites = songs.filter((song) => song.kind === "favourite");
    const wanted = songs.flatMap((song) => {
      const last = song === favourites.at(-1);
      if (song.kind === "now" || (song.kind === "favourite" && !last)) return [];
      const title = song.kind === "choosing" ? "Still choosing" : song.name!;
      const line = song.kind === "choosing" ? minutes(song.ms) : last ? "last song" : "next";
      const paper = { next: paint.nextLabel, choosing: paint.choosingLabel, favourite: paint.favourite }[song.kind as "next"];
      return [{ key: song.kind, title, line, paper, from: along(song.from), to: along(song.to), width: labelWidth(title, line), height: 53 }];
    });
    const avoid = [
      { x: carX - 36 * carSize, y: carY - 32 * carSize, width: 72 * carSize, height: 60 * carSize },
      { x: towerX - 20 * towerSize, y: towerY - 94 * towerSize, width: 40 * towerSize, height: 98 * towerSize },
    ];
    // The next song matters most, then the one to arrive to.
    const order = ["next", "favourite", "choosing"];
    wanted.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    const area = { x: 8, y: top / scale + 4, width: WIDE - 16, height: ground - top / scale - 8 };
    return placeLabels(road, wanted, avoid, area);
  }, [songs, road, along, paint, carX, carY, carSize, towerX, towerY, towerSize, top, scale, ground]);

  const arrived = scene === "arrived";
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height} viewBox={`0 0 ${WIDE} ${height / scale}`}>
        <G transform={land}>
          <Hills at={s.hills} paint={paint} />
          {arrived && <Path d="M96 500 206 474 320 500 330 540 206 566 84 540Z" fill={paint.landShade} />}
        </G>
        <Path d={road.strip(0, 1, 1)} fill={paint.road} />
        {arrived && <Path d={road.strip(0, 0.985, 0.8)} fill={paint.favourite} />}
        {!arrived && songs.length === 0 && <Path d={road.dashes(0, 1, 13)} fill={paint.dash} />}
        {songs.map((song, i) => {
          const from = along(song.from) + (i > 0 ? 0.005 : 0);
          const to = along(song.to);
          return song.kind === "choosing" ? (
            <Path key={i} d={road.dashes(from, to, Math.max(1, Math.round((to - from) * 22)))} fill={paint.dash} />
          ) : (
            <Path key={i} d={road.strip(from, to, 0.74)} fill={paint[song.kind]} />
          );
        })}
        {paint.glow && (
          <>
            <Defs>
              <RadialGradient id="lamp" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={paint.favourite} stopOpacity={1} />
                <Stop offset="1" stopColor={paint.favourite} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={towerX} cy={towerY - 67 * towerSize} r={100 * towerSize} fill="url(#lamp)" opacity={0.5} />
          </>
        )}
        <Tower at={[towerX, towerY, towerSize]} />
        {s.trees.map((spot, i) => <Tree key={i} at={place(spot)} />)}
        {s.rocks.map((spot, i) => <Rock key={i} at={place(spot)} />)}
      </Svg>
      <Car x={carX} y={carY} size={carSize} scale={scale} width={width} moving={moving} />
      {labels.map((label) => (
        <View
          key={label.key}
          style={{
            position: "absolute",
            left: label.x * scale,
            top: label.y * scale,
            width: label.width * scale,
            height: label.height * scale,
            borderRadius: 14 * scale,
            paddingHorizontal: 13 * scale,
            justifyContent: "center",
            backgroundColor: label.paper,
          }}
        >
          {/* Part of the drawing, so it scales with it. The sheet has the same words. */}
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: paint.labelText, fontSize: 17 * scale, fontWeight: "700" }}>
            {label.title}
          </Text>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: paint.labelText, fontSize: 14 * scale }}>
            {label.line}
          </Text>
        </View>
      ))}
    </View>
  );
}

const NO_SONGS: Stretch[] = [];

/** Roughly how wide the words are. Long names end in "…". */
const labelWidth = (title: string, line: string) => Math.min(170, Math.max(title.length * 9.2, line.length * 7.4) + 28);

/** The car, on its own layer so it can hum. It spans the screen, so its middle is the road's middle. */
function Car({ x, y, size, scale, width, moving }: { x: number; y: number; size: number; scale: number; width: number; moving: boolean }) {
  const hum = useLoop(moving, 500);
  const up = 34 * size;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        transform: [{ translateY: (y - up) * scale }, { translateY: hum.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -1.5, 0] }) }],
      }}
    >
      <Svg width={width} height={64 * size * scale} viewBox={`0 0 ${WIDE} ${64 * size}`}>
        <G transform={`translate(${x} ${up}) scale(${size})`}>
          <Ellipse cx={0} cy={20} rx={36} ry={7} fill="#1D0B20" opacity={0.45} />
          <Path d="M-29 13h12v9h-12zM17 13h12v9H17z" fill="#1D0B20" />
          <Path d="M-20-25h40l8 20H-28z" fill="#0E6F78" />
          <Path d="M-16.5-21h33l5.5 14H-22z" fill="#BFEDEA" />
          <Path d="M2-21h14.5l5.5 14H-4z" fill="#8CD3D2" />
          <Path d="M-20-25h40l-3-5h-34z" fill="#3CC4C0" />
          <Path d="M-31-6h62l2 9v13h-66V3z" fill="#1FA6A6" />
          <Path d="M0-6h31l2 9v13H0z" fill="#17898C" />
          <Path d="M-32-1h12v7h-12zM20-1h12v7H20z" fill="#FF3B2F" />
          <Path d="M-9 4H9v6H-9z" fill="#FFF3E8" />
          <Path d="M-33 11h66v5h-66z" fill="#0E5C64" />
        </G>
      </Svg>
    </Animated.View>
  );
}

const Hills = memo(function Hills({ at: o, paint }: { at: number; paint: RoadPaint }) {
  return (
    <>
      <Path d={`M0 ${o + 40} 60 ${o} 128 ${o + 34} 205 ${o - 14} 290 ${o + 30} 350 ${o + 4} 412 ${o + 38}V915H0Z`} fill={paint.far} />
      <Path
        d={`M60 ${o} 128 ${o + 34} 96 ${o + 60}ZM205 ${o - 14} 290 ${o + 30} 232 ${o + 62}ZM350 ${o + 4} 412 ${o + 38} 372 ${o + 64}Z`}
        fill={paint.farShade}
      />
      <Path d={`M0 ${o + 72} 84 ${o + 42} 176 ${o + 84} 262 ${o + 50} 412 ${o + 88}V915H0Z`} fill={paint.mid} />
      <Path d={`M84 ${o + 42} 176 ${o + 84} 118 ${o + 122}ZM262 ${o + 50} 412 ${o + 88} 318 ${o + 120}Z`} fill={paint.midShade} />
      <Path d={`M0 ${o + 118} 150 ${o + 104} 412 ${o + 126}V915H0Z`} fill={paint.land} />
      <Path d="M0 480 74 430 30 580ZM412 470 344 560 412 610ZM210 640 300 610 262 700ZM0 640 60 610 48 720 0 730Z" fill={paint.landShade} />
      <Path d="M250 420 330 396 300 452ZM150 520 214 494 206 560Z" fill={paint.landLight} />
    </>
  );
});

const put = ([x, y, size]: Spot) => `translate(${x} ${y}) scale(${size})`;

export function Tower({ at }: { at: Spot }) {
  return (
    <G transform={put(at)}>
      <Path d="M-22 0h30v6h-30z" fill="#B93A35" opacity={0.5} />
      <Path d="M-5-58h5V0h-8z" fill="#FFF3E8" />
      <Path d="M0-58h5L8 0H0z" fill="#D9B3B5" />
      <Path d="M-15-72h15v14h-11z" fill="#FFF3E8" />
      <Path d="M0-72h15l-4 14H0z" fill="#D9B3B5" />
      <Path d="M-13-69h26v4h-26z" fill="#FFD02E" />
      <Path d="M-9-78h18l5 6h-28z" fill="#E8442E" />
      <Path d="M-1-92h2v14h-2z" fill="#331538" />
    </G>
  );
}

function Tree({ at }: { at: Spot }) {
  return (
    <G transform={put(at)}>
      <Path d="M-2.5 0h5v9h-5z" fill="#5B2145" />
      <Path d="M0-34-13 1H0Z" fill="#2C8C7E" />
      <Path d="M0-34 13 1H0Z" fill="#1C6A66" />
    </G>
  );
}

function Rock({ at }: { at: Spot }) {
  return (
    <G transform={put(at)}>
      <Path d="M-14 6-7-6 3-9 6 6Z" fill="#FF8A66" />
      <Path d="M3-9 13-1 16 6H6Z" fill="#B93A35" />
    </G>
  );
}

// ---- The strip above the playlists and songs ---------------------------------

const BAND_ROAD = makeRoad(
  [
    [-24, 206, 60, 206, 70, 70, 150, 70],
    [150, 70, 236, 70, 196, 196, 282, 196],
    [282, 196, 356, 196, 330, 92, 366, 74],
  ],
  50,
  20,
);
const BAND_START = 0.05;

/** How the time is filled: shares of the trip, from 0 to 1. */
export type Filled = { chosen: number; shuffled: number; favourites: number[] };

export function RoadBand({ paint, width, filled }: { paint: RoadPaint; width: number; filled: Filled | null }) {
  const along = (part: number) => BAND_START + part * (1 - BAND_START);
  let at = 0;
  const next = (share: number) => {
    const from = along(at);
    at = Math.min(1, at + share);
    return [from, along(at) - 0.005] as const;
  };
  const chosen = filled && next(filled.chosen);
  const shuffled = filled && next(filled.shuffled);
  const favourites = filled?.favourites.map(next) ?? [];
  return (
    <Svg width={width} height={(width / WIDE) * 290} viewBox={`0 0 ${WIDE} 290`}>
      <Path d="M0 50 70 16 150 44 236 6 330 40 412 14V290H0Z" fill={paint.far} />
      <Path d="M70 16 150 44 108 74ZM236 6 330 40 268 72Z" fill={paint.farShade} />
      <Path d="M0 92 120 70 260 98 412 72V290H0Z" fill={paint.land} />
      <Path d="M120 70 260 98 176 134ZM0 150 50 128 30 190ZM330 150 412 120V200Z" fill={paint.landShade} />
      <Path d={BAND_ROAD.strip(0, 1, 1)} fill={paint.road} />
      {!filled && <Path d={BAND_ROAD.dashes(0.04, 1, 16)} fill={paint.dash} />}
      {chosen && <Path d={BAND_ROAD.strip(chosen[0], chosen[1], 0.74)} fill={paint.now} />}
      {shuffled && shuffled[1] > shuffled[0] && (
        <>
          <Path d={BAND_ROAD.strip(shuffled[0], shuffled[1], 0.74)} fill={paint.next} />
          <Path
            d={BAND_ROAD.dashes(shuffled[0], shuffled[1], Math.max(1, Math.round((shuffled[1] - shuffled[0]) * 15)))}
            fill={paint.road}
          />
        </>
      )}
      {favourites.map(([from, to], i) => <Path key={i} d={BAND_ROAD.strip(from, to, 0.74)} fill={paint.favourite} />)}
      <Tower at={[367, 82, 0.8]} />
      <Tree at={[226, 92, 0.8]} />
      <Tree at={[248, 98, 0.6]} />
      <Tree at={[108, 196, 0.95]} />
      <Rock at={[180, 212, 0.8]} />
    </Svg>
  );
}
