/** "under a minute", "12 min" or "1 h 5 min". */
export function minutes(ms: number): string {
  if (ms < 60_000) return "under a minute";
  const total = Math.round(ms / 60_000);
  if (total < 60) return `${total} min`;
  const hours = `${Math.floor(total / 60)} h`;
  return total % 60 === 0 ? hours : `${hours} ${total % 60} min`;
}

/** A song's length: "4:16". */
export function songLength(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
