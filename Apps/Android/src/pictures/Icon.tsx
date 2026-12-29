// Line icons, drawn here so no icon library is needed.
import Svg, { Path } from "react-native-svg";

const PATHS = {
  drive: "M4 12l2-5.4A2 2 0 0 1 7.9 5.3h8.2A2 2 0 0 1 18 6.6L20 12v4H4v-4ZM4 12h16M4 16v2.6h3V16M17 16v2.6h3V16M7 14h1.4M15.6 14H17",
  walk: "M13.4 5.6a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8ZM12 8.4l-1.6 5.8 3 3 1 4.3M10.4 14.2 7.8 21.4M12 8.4l-3.8 2-.9 3.4M12 8.4l2.4 3.4 3.2 1",
  bicycle:
    "M5.5 19.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM18.5 19.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5.5 16 9 9h6l3.5 7M9 9l3.4 7H5.5M12.4 16 15 9l-.9-2.6h2.6M7.4 9H10",
  transit:
    "M6 4h12a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 16V5.5A1.5 1.5 0 0 1 6 4ZM4.5 12h15M12 4v8M7 17.5V20M17 17.5V20M7.5 14.8h1M15.5 14.8h1",
  star: "M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8Z",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8ZM9 19.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z",
  back: "M14.5 5 7.5 12l7 7",
  forward: "M9.5 5l7 7-7 7",
  tick: "M5 12.5l4.8 4.8L19 7.5",
};

type Props = { name: keyof typeof PATHS; size: number; color: string; fill?: string };

export function Icon({ name, size, color, fill = "none" }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill}>
      <Path d={PATHS[name]} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
