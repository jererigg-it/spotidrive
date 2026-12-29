/** "under a minute", "12 min" or "1 h 5 min". */
export function minutes(ms: number): string {
  if (ms < 60_000) return "under a minute";
  const total = Math.round(ms / 60_000);
  if (total < 60) return `${total} min`;
  return `${Math.floor(total / 60)} h ${total % 60} min`;
}
