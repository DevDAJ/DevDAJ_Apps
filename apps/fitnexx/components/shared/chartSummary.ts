/** Rounds to one decimal and groups thousands, for screen reader chart summaries. */
export function spoken(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString();
}

/** "up 5 percent" / "down 3 percent" / "no change" from the last two values. */
export function changePhrase(values: number[]): string {
  const [prev, last] = values.slice(-2);
  if (prev === undefined || last === undefined || prev === last) return "no change";
  if (prev === 0) return "up from zero";
  const pct = Math.round(((last - prev) / prev) * 100);
  return pct === 0 ? "no change" : `${pct > 0 ? "up" : "down"} ${Math.abs(pct)} percent`;
}
