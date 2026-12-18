import { describe, expect, test } from "vite-plus/test";
import type { Workout } from "../types";
import { computeVolumeDensity } from "./volumeDensity";

const workout = (date: string, totalVolume: number): Workout => ({
  id: "w1",
  date,
  title: "Workout",
  duration: 3600,
  totalVolume,
  exercises: [
    {
      exerciseName: "Bench Press",
      sets: [{ weight: 100, reps: 5, setType: "normal" }],
    },
  ],
});

describe("computeVolumeDensity", () => {
  test("includes a workout from now in the last bucket and ends at now", () => {
    const now = new Date();
    const points = computeVolumeDensity([workout(now.toISOString(), 500)], 90);

    const last = points[points.length - 1];
    expect(last.volume).toBe(500);
    expect(Math.abs(last.date.getTime() - now.getTime())).toBeLessThan(60_000);
  });
});
