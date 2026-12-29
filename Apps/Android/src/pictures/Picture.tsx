// The current theme's picture. Screens use these and never ask which theme it is.
import { View } from "react-native";
import { RoadBand, RoadPicture, type Filled, type PictureProps } from "@/pictures/RoadPicture";
import { TapeBand, TapePicture } from "@/pictures/TapePicture";
import { useTheme } from "@/theme/theme";

/** Fills the space between a screen's heading and its bottom panel. */
export function Picture({ label = "", done = 0, ...props }: PictureProps & { label?: string; done?: number }) {
  const { picture, fonts } = useTheme();
  return picture.kind === "road" ? (
    <RoadPicture {...props} paint={picture} />
  ) : (
    // Handwriting has to be big, so an address is cut at its first comma.
    <TapePicture {...props} paint={picture} label={label.split(",")[0]} done={done} handwriting={fonts.hand} lettering={fonts.bold} />
  );
}

/** The strip above a list. `filled` shows how the songs use the time, once that's known. */
export function Band({ width, filled = null }: { width: number; filled?: Filled | null }) {
  const { picture } = useTheme();
  return (
    <View style={{ height: (width / 412) * 238 }} importantForAccessibility="no-hide-descendants">
      {picture.kind === "road" ? (
        <RoadBand paint={picture} width={width} filled={filled} />
      ) : (
        <TapeBand paint={picture} width={width} filled={filled} />
      )}
    </View>
  );
}
