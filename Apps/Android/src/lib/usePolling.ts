// Repeats a check while its screen is showing and the app is in front, and
// stops otherwise. During a drive Maps is in front, so the phone does nothing.
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { AppState } from "react-native";

/** Coming back this soon after a check isn't worth another one. */
const JUST_CHECKED_MS = 2_000;

/**
 * Runs `task` when the screen is shown, then every `everyMs`.
 * With `everyMs` null it runs once each time the screen is shown.
 */
export function usePolling(task: () => Promise<void>, everyMs: number | null) {
  const latest = useRef(task);
  latest.current = task;
  const lastRun = useRef(0);
  const running = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setInterval> | null = null;

      async function run() {
        if (running.current) return; // a slow reply mustn't pile up more requests
        running.current = true;
        lastRun.current = Date.now();
        try {
          await latest.current();
        } finally {
          running.current = false;
        }
      }
      function start() {
        if (Date.now() - lastRun.current > JUST_CHECKED_MS) void run();
        if (everyMs !== null) timer ??= setInterval(() => void run(), everyMs);
      }
      function stop() {
        if (timer) clearInterval(timer);
        timer = null;
      }

      if (AppState.currentState !== "background") start();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") start();
        else stop();
      });
      return () => {
        stop();
        sub.remove();
      };
    }, [everyMs]),
  );
}
