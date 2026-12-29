// The small pictures in the theme picker. Each keeps its own theme's colours,
// whichever one is on.
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { Tower } from "@/pictures/RoadPicture";
import type { ThemeName } from "@/theme/themes";

export function ThemeCard({ theme }: { theme: ThemeName }) {
  return (
    <Svg width="100%" style={{ aspectRatio: 1.6, borderRadius: 10, overflow: "hidden" }} viewBox="0 0 160 100">
      {theme === "road" ? (
        <>
          <Path d="M0 0h160v100H0z" fill="#FFC9A6" />
          <Path d="M0 48 30 28 66 46 104 22 160 44V100H0Z" fill="#FF9F7E" />
          <Path d="M0 60 70 48 160 60V100H0Z" fill="#F4573E" />
          <Path d="M58 100C58 76 112 84 104 66 100 56 78 62 84 50L90 51C88 60 112 54 118 66 126 84 96 80 94 100Z" fill="#331538" />
          <Path d="M64 100C66 84 112 84 107 67 114 82 92 82 88 100Z" fill="#FFD02E" />
          <Tower at={[88, 52, 0.36]} />
        </>
      ) : (
        <>
          <Path d="M0 0h160v100H0z" fill="#2B57B0" />
          <Rect x={22} y={15} width={116} height={72} rx={6} fill="#23262E" />
          <Rect x={28} y={21} width={104} height={52} rx={4} fill="#F5F6F7" />
          <Path d="M28 42h104v7H28z" fill="#FF6A21" />
          <Rect x={44} y={45} width={72} height={22} rx={11} fill="#23262E" />
          {[60, 100].map((x) => <Circle key={x} cx={x} cy={56} r={7} fill="#FFFFFF" />)}
          {[60, 100].map((x) => <Circle key={x} cx={x} cy={56} r={3} fill="#23262E" />)}
          <Path d="M36 32h46" stroke="#1B2A6B" strokeWidth={3} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
