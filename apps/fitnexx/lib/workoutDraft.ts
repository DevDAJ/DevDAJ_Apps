import type { ExerciseEntry, WorkoutSet } from "./types";

/** A set with nothing logged: no reps, or no time for cardio. */
function isEmptySet(ex: ExerciseEntry, set: WorkoutSet): boolean {
  return ex.kind === "cardio" ? !set.durationSec : !set.reps;
}

/** Drops empty sets, then exercises left with no sets, so they never count toward volume or PRs. */
export function withoutEmptySets(exercises: ExerciseEntry[]): ExerciseEntry[] {
  return exercises
    .map((ex) => ({ ...ex, sets: ex.sets.filter((set) => !isEmptySet(ex, set)) }))
    .filter((ex) => ex.sets.length > 0);
}

/**
 * Sets that look unfinished: empty ones (no reps, or no time for cardio), and, once the user
 * ticks sets off at all, the ones still unticked.
 */
export function unfinishedSets(
  exercises: ExerciseEntry[],
  done: boolean[][],
): { empty: number; unticked: number } {
  const usesTicks = done.some((row) => row?.some(Boolean));
  let empty = 0;
  let unticked = 0;
  exercises.forEach((ex, ei) =>
    ex.sets.forEach((set, si) => {
      if (isEmptySet(ex, set)) empty++;
      if (usesTicks && !done[ei]?.[si]) unticked++;
    }),
  );
  return { empty, unticked };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Local "YYYY-MM-DD" and "HH:MM" for an ISO timestamp. */
export function toDateTimeText(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Parses local "YYYY-MM-DD" and "HH:MM" into an ISO timestamp, or null when invalid. */
export function fromDateTimeText(date: string, time: string): string | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const tm = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!dm || !tm) return null;
  const [y, mo, d, h, mi] = [dm[1], dm[2], dm[3], tm[1], tm[2]].map(Number);
  const out = new Date(y, mo - 1, d, h, mi);
  // Rejects rollovers such as 2026-02-31 or 25:00.
  if (out.getMonth() !== mo - 1 || out.getDate() !== d || out.getHours() !== h || mi > 59) {
    return null;
  }
  return out.toISOString();
}
