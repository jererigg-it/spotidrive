// Checks a position sent by the phone.
import type { Fix } from "./liveTrip";

const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function readFix(body: unknown): Fix | null {
  const b = (body ?? {}) as Record<string, unknown>;
  const lat = number(b.lat);
  const lng = number(b.lng);
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, accuracy: number(b.accuracy), speed: number(b.speed) };
}
