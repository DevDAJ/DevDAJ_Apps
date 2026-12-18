export type Period = "AM" | "PM";

export function to24(h12: number, period: Period): number {
  return (h12 % 12) + (period === "PM" ? 12 : 0);
}

export function from24(hour24: number): { h12: number; period: Period } {
  return {
    h12: hour24 % 12 || 12,
    period: hour24 < 12 ? "AM" : "PM",
  };
}

export function formatTimeOfDay(hour: number, minute: number, use24: boolean): string {
  const mm = String(minute).padStart(2, "0");
  if (use24) {
    return `${String(hour).padStart(2, "0")}:${mm}`;
  }
  const { h12, period } = from24(hour);
  return `${h12}:${mm} ${period}`;
}

export function parseWheelInput(text: string, min: number, max: number): number | undefined {
  const trimmed = text.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < min || value > max) return undefined;
  return value;
}
