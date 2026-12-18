import type { Workout, WorkoutSet } from "./types";

/** Working sets (no warmups) from the most recent saved workout that has this exercise, or null. */
export function lastPerformance(workouts: Workout[], exerciseName: string): WorkoutSet[] | null {
  const name = exerciseName.toLowerCase();
  let latest: { date: string; sets: WorkoutSet[] } | null = null;
  for (const w of workouts) {
    if (latest && w.date <= latest.date) continue;
    const entry = w.exercises.find((e) => e.exerciseName.toLowerCase() === name);
    const sets = entry?.sets.filter((s) => s.setType !== "warmup") ?? [];
    if (sets.length > 0) latest = { date: w.date, sets };
  }
  return latest?.sets ?? null;
}

/** "60 kg × 8, 8, 7" when every set used one weight, else "60 kg × 8, 62.5 kg × 6". */
export function formatLastPerformance(sets: WorkoutSet[], unit: string): string {
  const load = (w: number) => (w > 0 ? `${w} ${unit}` : "Bodyweight");
  if (sets.every((s) => s.weight === sets[0].weight)) {
    return `${load(sets[0].weight)} × ${sets.map((s) => s.reps).join(", ")}`;
  }
  return sets.map((s) => `${load(s.weight)} × ${s.reps}`).join(", ");
}
