import type { ExerciseEntry, WeightUnit, Workout } from "./types";

export const KM_PER_MILE = 1.609344;

export function parseDuration(text: string): number | undefined {
  const raw = text.trim();
  if (!raw) return undefined;

  if (raw.includes(":")) {
    const parts = raw.split(":").map((part) => part.trim());
    if (parts.some((part) => part === "" || !/^\d+$/.test(part))) return undefined;
    const nums = parts.map((part) => Number(part));
    if (nums.some((value) => !Number.isFinite(value) || value < 0)) return undefined;
    if (nums.length === 2) {
      const [minutes, seconds] = nums;
      if (seconds >= 60) return undefined;
      return minutes * 60 + seconds;
    }
    if (nums.length === 3) {
      const [hours, minutes, seconds] = nums;
      if (minutes >= 60 || seconds >= 60) return undefined;
      return hours * 3600 + minutes * 60 + seconds;
    }
    return undefined;
  }

  const normalized = raw.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return undefined;
  const minutes = Number(normalized);
  if (!Number.isFinite(minutes) || minutes < 0) return undefined;
  return Math.round(minutes * 60);
}

export function formatDuration(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, "0") : String(minutes);
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}:${mm}:${ss}`;
  return `${minutes}:${ss}`;
}

export function toDisplaySpeed(kmh: number, unit: WeightUnit): number {
  return unit === "lbs" ? kmh / KM_PER_MILE : kmh;
}

export function fromDisplaySpeed(value: number, unit: WeightUnit): number {
  return unit === "lbs" ? value * KM_PER_MILE : value;
}

export function speedUnitLabel(unit: WeightUnit): "km/h" | "mph" {
  return unit === "lbs" ? "mph" : "km/h";
}

export function cardioTotals(entry: ExerciseEntry): { durationSec: number; distanceKm: number } {
  const rounds = entry.rounds ?? 1;
  let durationSec = 0;
  let distanceKm = 0;
  for (const set of entry.sets) {
    const setDuration = set.durationSec ?? 0;
    const speed = set.speed ?? 0;
    durationSec += setDuration;
    distanceKm += (speed * setDuration) / 3600;
  }
  return { durationSec: durationSec * rounds, distanceKm: distanceKm * rounds };
}

export function isCardio(entry: ExerciseEntry): boolean {
  return entry.kind === "cardio";
}

export function withoutCardio(workouts: Workout[]): Workout[] {
  return workouts.map((workout) => ({
    ...workout,
    exercises: workout.exercises.filter((entry) => !isCardio(entry)),
  }));
}
