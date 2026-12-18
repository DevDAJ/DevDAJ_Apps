import { describe, expect, test } from "vite-plus/test";
import type { Workout } from "../types";
import { computeStrengthBalance } from "./strengthBalance";

const workout = (id: string, date: string, exerciseName: string, weight: number): Workout => ({
  id,
  date,
  title: "Workout",
  duration: 3600,
  totalVolume: weight * 5,
  exercises: [
    {
      exerciseName,
      sets: [{ weight, reps: 5, setType: "normal" }],
    },
  ],
});

describe("computeStrengthBalance", () => {
  test("does not flag romanian deadlift as deadlift imbalance", () => {
    const workouts = [
      workout("w1", "2026-01-01T10:00:00Z", "Romanian Deadlift", 80),
      workout("w2", "2026-01-03T10:00:00Z", "Romanian Deadlift", 80),
      workout("w3", "2026-01-05T10:00:00Z", "Romanian Deadlift", 80),
    ];

    const findings = computeStrengthBalance(workouts);
    expect(findings.find((f) => f.pair.id === "romanian-dead")).toBeUndefined();
  });

  test("computes RDL to deadlift ratio when both are present", () => {
    const workouts = [
      {
        id: "w1",
        date: "2026-01-01T10:00:00Z",
        title: "Workout",
        duration: 3600,
        totalVolume: 1000,
        exercises: [
          {
            exerciseName: "Deadlift",
            sets: [{ weight: 100, reps: 5, setType: "normal" as const }],
          },
          {
            exerciseName: "Romanian Deadlift",
            sets: [{ weight: 100, reps: 5, setType: "normal" as const }],
          },
        ],
      },
      {
        id: "w2",
        date: "2026-01-03T10:00:00Z",
        title: "Workout",
        duration: 3600,
        totalVolume: 1000,
        exercises: [
          {
            exerciseName: "Deadlift",
            sets: [{ weight: 100, reps: 5, setType: "normal" as const }],
          },
          {
            exerciseName: "Romanian Deadlift",
            sets: [{ weight: 100, reps: 5, setType: "normal" as const }],
          },
        ],
      },
      {
        id: "w3",
        date: "2026-01-05T10:00:00Z",
        title: "Workout",
        duration: 3600,
        totalVolume: 1000,
        exercises: [
          {
            exerciseName: "Deadlift",
            sets: [{ weight: 100, reps: 5, setType: "normal" as const }],
          },
          {
            exerciseName: "Romanian Deadlift",
            sets: [{ weight: 100, reps: 5, setType: "normal" as const }],
          },
        ],
      },
    ];

    const findings = computeStrengthBalance(workouts);
    const rdl = findings.find((f) => f.pair.id === "romanian-dead");
    expect(rdl).toBeDefined();
    // Same weight/reps on both lifts gives 1RM ratio of 1.0 (RDL / Deadlift)
    expect(rdl?.ratio).toBeCloseTo(1.0, 2);
  });
});
