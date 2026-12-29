// The small movements in the pictures. They only run while music plays, and not
// at all if the phone is set to reduce motion.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

function useReducedMotion() {
  const [reduced, setReduced] = useState(true); // still until we know
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** Goes from 0 to 1 every `ms`, over and over, while `moving`. */
export function useLoop(moving: boolean, ms: number) {
  const value = useRef(new Animated.Value(0)).current;
  const run = !useReducedMotion() && moving;
  useEffect(() => {
    if (!run) return;
    const loop = Animated.loop(
      Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => {
      loop.stop();
      value.setValue(0);
    };
  }, [run, ms, value]);
  return value;
}
