import { describe, expect, it } from "vite-plus/test";
import { formatLastPerformance, lastPerformance } from "./lastPerformance";
import type { Workout, WorkoutSet } from "./types";

const set = (weight: number, reps: number, setType: WorkoutSet["setType"] = "normal") => ({
  weight,
  reps,
  setType,
});

const workout = (id: string, date: string, name: string, sets: WorkoutSet[]): Workout => ({
  id,
  date,
  title: id,
  exercises: [{ exerciseName: name, sets }],
  duration: 0,
  totalVolume: 0,
});

describe("lastPerformance", () => {
  it("returns working sets from the most recent workout with the exercise, in any order", () => {
    const workouts = [
      workout("old", "2026-12-01T10:00:00.000Z", "Bench Press", [set(55, 8)]),
      workout("new", "2026-12-10T10:00:00.000Z", "Bench Press", [
        set(40, 10, "warmup"),
        set(60, 8),
        set(60, 7),
      ]),
      workout("other", "2026-12-12T10:00:00.000Z", "Squat", [set(100, 5)]),
    ];
    expect(lastPerformance(workouts, "bench press")).toEqual([set(60, 8), set(60, 7)]);
  });

  it("skips a workout with only warmups and returns null without history", () => {
    const workouts = [
      workout("a", "2026-12-01T10:00:00.000Z", "Row", [set(50, 10)]),
      workout("b", "2026-12-05T10:00:00.000Z", "Row", [set(30, 10, "warmup")]),
    ];
    expect(lastPerformance(workouts, "Row")).toEqual([set(50, 10)]);
    expect(lastPerformance(workouts, "Deadlift")).toBeNull();
  });
});

describe("formatLastPerformance", () => {
  it("groups reps under one weight when all sets match", () => {
    expect(formatLastPerformance([set(60, 8), set(60, 8), set(60, 7)], "kg")).toBe(
      "60 kg × 8, 8, 7",
    );
  });

  it("lists each set when weights differ", () => {
    expect(formatLastPerformance([set(60, 8), set(0, 12)], "lbs")).toBe(
      "60 lbs × 8, Bodyweight × 12",
    );
  });
});
