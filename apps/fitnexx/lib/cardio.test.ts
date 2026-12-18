import { describe, expect, test } from "vite-plus/test";
import {
  cardioTotals,
  formatDuration,
  fromDisplaySpeed,
  isCardio,
  KM_PER_MILE,
  parseDuration,
  speedUnitLabel,
  toDisplaySpeed,
  withoutCardio,
} from "./cardio";
import type { ExerciseEntry, Workout } from "./types";

describe("cardio helpers", () => {
  test("parseDuration handles mm:ss, hh:mm:ss, plain minutes and invalid input", () => {
    expect(parseDuration("1:30")).toBe(90);
    expect(parseDuration("1:02:05")).toBe(3725);
    expect(parseDuration("45")).toBe(2700);
    expect(parseDuration("1,5")).toBe(90);
    expect(parseDuration("  0:45  ")).toBe(45);
    expect(parseDuration("")).toBeUndefined();
    expect(parseDuration("abc")).toBeUndefined();
    expect(parseDuration("1:90")).toBeUndefined();
    expect(parseDuration("-1:00")).toBeUndefined();
  });

  test("formatDuration formats seconds", () => {
    expect(formatDuration(90)).toBe("1:30");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(0)).toBe("0:00");
  });

  test("speed conversion and labels follow weight unit", () => {
    expect(speedUnitLabel("kg")).toBe("km/h");
    expect(speedUnitLabel("lbs")).toBe("mph");
    expect(toDisplaySpeed(16, "kg")).toBe(16);
    expect(toDisplaySpeed(KM_PER_MILE * 10, "lbs")).toBeCloseTo(10);
    expect(fromDisplaySpeed(10, "lbs")).toBeCloseTo(16.09344);
    expect(fromDisplaySpeed(12, "kg")).toBe(12);
  });

  test("cardioTotals sums duration and distance with rounds", () => {
    const entry: ExerciseEntry = {
      exerciseName: "Treadmill",
      kind: "cardio",
      rounds: 4,
      sets: [
        { weight: 0, reps: 0, setType: "normal", durationSec: 30, speed: 16 },
        { weight: 0, reps: 0, setType: "normal", durationSec: 60, speed: 6 },
      ],
    };
    expect(cardioTotals(entry)).toEqual({ durationSec: 360, distanceKm: 0.9333333333333333 });
  });

  test("cardioTotals treats missing values as 0 and defaults rounds to 1", () => {
    const entry: ExerciseEntry = {
      exerciseName: "Bike",
      kind: "cardio",
      sets: [{ weight: 0, reps: 0, setType: "normal", durationSec: 600 }],
    };
    expect(cardioTotals(entry)).toEqual({ durationSec: 600, distanceKm: 0 });
  });

  test("isCardio and withoutCardio filter only cardio entries", () => {
    const cardio: ExerciseEntry = {
      exerciseName: "Run",
      kind: "cardio",
      sets: [{ weight: 0, reps: 0, setType: "normal", durationSec: 300, speed: 10 }],
    };
    const strength: ExerciseEntry = {
      exerciseName: "Squat",
      sets: [{ weight: 100, reps: 5, setType: "normal" }],
    };
    const workouts: Workout[] = [
      {
        id: "w1",
        date: "2026-01-01",
        title: "Mixed",
        duration: 0,
        totalVolume: 0,
        exercises: [strength, cardio],
      },
    ];

    expect(isCardio(cardio)).toBe(true);
    expect(isCardio(strength)).toBe(false);
    const filtered = withoutCardio(workouts);
    expect(filtered[0].exercises).toEqual([strength]);
    expect(workouts[0].exercises).toHaveLength(2);
  });
});
