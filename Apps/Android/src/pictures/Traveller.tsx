// Who is on the road, seen from behind: a car, a bus, a stick man or a bike,
// depending on how the trip is made. All four are drawn around the car's middle,
// so x = 0 is the middle of the road and the wheels or feet are at about y = 20.
import { memo, type ReactNode } from "react";
import { Animated } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import type { TravelMode } from "@/lib/api";
import { useLoop } from "@/pictures/motion";

const BODY = "#1FA6A6";
const SHADE = "#17898C";
const LIGHT = "#3CC4C0";
const DEEP = "#0E5C64";
const GLASS = "#BFEDEA";
const GLASS_SHADE = "#8CD3D2";
const DARK = "#1D0B20";
const LAMP = "#FF3B2F";
const CREAM = "#FFF3E8";
const SUN = "#FFD02E";

type Look = {
  /** How far it reaches above its middle, and to each side. */
  up: number;
  side: number;
  Drawing: () => ReactNode;
  /** How long two bumps or steps take, while music plays. */
  ms: number;
  /** Up and down, and leaning from side to side. */
  bob: number;
  lean: number;
};

/** Everything drawn reaches this far below the middle: the shadow's edge. */
export const DOWN = 28;

export const TRAVELLERS: Record<TravelMode, Look> = {
  drive: { up: 32, side: 36, Drawing: Car, ms: 1000, bob: 1.5, lean: 0 },
  transit: { up: 62, side: 38, Drawing: Bus, ms: 1600, bob: 1.5, lean: 0 },
  walk: { up: 66, side: 27, Drawing: StickMan, ms: 1000, bob: 3, lean: 3 },
  bicycle: { up: 72, side: 32, Drawing: Bike, ms: 1200, bob: 0, lean: 2.5 },
};

type Props = {
  mode: TravelMode;
  x: number;
  y: number;
  size: number;
  /** The drawing's units to the phone's. */
  scale: number;
  /** The whole screen's. The layer spans it, so its middle is the road's middle. */
  width: number;
  moving: boolean;
};

/** On its own layer, so it can move without the landscape being drawn again. */
export function Traveller({ mode, x, y, size, scale, width, moving }: Props) {
  const { up, Drawing, ms, bob, lean } = TRAVELLERS[mode];
  const loop = useLoop(moving, ms);
  // A step or a bump on each half. It starts and ends upright, so stopping doesn't jump.
  const lift = loop.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -bob, 0, -bob, 0] });
  const tilt = loop.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: ["0deg", `${lean}deg`, `${-lean}deg`, "0deg"] });
  const top = (up + 2) * size;
  const height = top + DOWN * size;
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        transformOrigin: "50% 100%", // leans from the ground, not from its middle
        transform: [{ translateY: (y - top) * scale }, { translateY: lift }, { rotate: tilt }],
      }}
    >
      <Svg width={width} height={height * scale} viewBox={`0 0 ${(width / scale).toFixed(2)} ${height}`}>
        <G transform={`translate(${x} ${top}) scale(${size})`}>
          <Drawing />
        </G>
      </Svg>
    </Animated.View>
  );
}

function Shadow({ width }: { width: number }) {
  return <Ellipse cx={0} cy={20} rx={width} ry={7} fill={DARK} opacity={0.45} />;
}

function Car() {
  return (
    <>
      <Shadow width={36} />
      <Path d="M-29 13h12v9h-12zM17 13h12v9H17z" fill={DARK} />
      <Path d="M-20-25h40l8 20H-28z" fill="#0E6F78" />
      <Path d="M-16.5-21h33l5.5 14H-22z" fill={GLASS} />
      <Path d="M2-21h14.5l5.5 14H-4z" fill={GLASS_SHADE} />
      <Path d="M-20-25h40l-3-5h-34z" fill={LIGHT} />
      <Path d="M-31-6h62l2 9v13h-66V3z" fill={BODY} />
      <Path d="M0-6h31l2 9v13H0z" fill={SHADE} />
      <Path d="M-32-1h12v7h-12zM20-1h12v7H20z" fill={LAMP} />
      <Path d="M-9 4H9v6H-9z" fill={CREAM} />
      <Path d="M-33 11h66v5h-66z" fill={DEEP} />
    </>
  );
}

function Bus() {
  return (
    <>
      <Shadow width={38} />
      <Path d="M-29 12h13v10h-13zM16 12h13v10H16z" fill={DARK} />
      <Path d="M-28-54h56l4 8v60h-64v-60z" fill={BODY} />
      <Path d="M0-54h28l4 8v60H0z" fill={SHADE} />
      <Path d="M-28-54h56l-4-6h-48z" fill={LIGHT} />
      <Path d="M-20-50h40v9h-40z" fill={DARK} />
      <Path d="M-15-47.5h22v4h-22z" fill={SUN} />
      <Path d="M-26-37h52v23h-52z" fill={GLASS} />
      <Path d="M4-37h22v23H-6z" fill={GLASS_SHADE} />
      <Path d="M-12-9h24v12h-24z" fill={DEEP} />
      <Path d="M-9-6h18v1.8h-18zM-9-2h18v1.8h-18z" fill={LIGHT} />
      <Path d="M-32-8h10v10h-10zM22-8h10v10H22z" fill={LAMP} />
      <Path d="M-9 5H9v5H-9z" fill={CREAM} />
      <Path d="M-33 11h66v5h-66z" fill={DEEP} />
    </>
  );
}

/** A round-ended line. */
function Line({ d, color, width }: { d: string; color: string; width: number }) {
  return <Path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
}

// The dark edge keeps the thin limbs clear of a white, yellow or dark road.
const Limbs = memo(function Limbs({ d }: { d: string }) {
  return (
    <>
      <Line d={d} color={DARK} width={12} />
      <Line d={d} color={BODY} width={7} />
    </>
  );
});

function StickMan() {
  return (
    <>
      <Shadow width={20} />
      <Circle cx={0} cy={-50} r={14} fill={DARK} />
      {/* Body, arms, then legs. */}
      <Limbs d="M0-39V-11M0-34-12-24-15-11M0-34 12-25 20-15M0-11-7 4-13 19M0-11 9 2 9 15" />
      <Circle cx={0} cy={-50} r={11.5} fill={BODY} />
      <Path d="M0-61.5A11.5 11.5 0 0 1 0-38.5Z" fill={SHADE} />
    </>
  );
}

function Bike() {
  return (
    <>
      <Shadow width={18} />
      {/* Back wheel, pedals and handlebars. */}
      <Line d="M0-6V17" color={DARK} width={14} />
      <Line d="M0-6V17" color="#7C8494" width={9} />
      <Line d="M0-4V15" color={CREAM} width={3} />
      <Line d="M-14 7h8M6-1h8" color={DARK} width={9} />
      <Line d="M-14 7h8M6-1h8" color={CREAM} width={4} />
      <Line d="M-25-29H25" color={DARK} width={10} />
      <Line d="M-25-29H25" color="#D9B3B5" width={5} />
      {/* The rider. */}
      <Circle cx={0} cy={-56} r={14} fill={DARK} />
      <Limbs d="M0-45V-20M0-41-12-37-17-29M0-41 12-37 17-29M0-18-12-8-10 5M0-18 12-14 10-3" />
      <Circle cx={0} cy={-55} r={11.5} fill={BODY} />
      <Path d="M-13.5-55A13.5 13.5 0 0 1 13.5-55L11-51H-11Z" fill={SUN} />
      <Path d="M0-68.5A13.5 13.5 0 0 1 13.5-55L11-51H0Z" fill="#E0A800" />
      {/* Saddle and back light. */}
      <Path d="M-9-21H9L4-13H-4Z" fill={DARK} />
      <Path d="M-4-10h8v6h-8z" fill={LAMP} />
    </>
  );
}
