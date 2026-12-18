import { describe, expect, it } from "vite-plus/test";
import { buildDemoData } from "./demoSeed";
import { dayKey } from "./streak";

describe("buildDemoData", () => {
  const today = new Date(2026, 11, 18);
  const data = buildDemoData(today);

  it("fills about 90 days that end before today", () => {
    expect(data.workouts.length).toBeGreaterThan(40);
    expect(Object.keys(data.waterLog)).toHaveLength(90);
    expect(data.waterLog[dayKey(today)]).toBeUndefined();
    expect(data.meals.every((m) => new Date(m.date) < today)).toBe(true);
  });

  it("is deterministic and keeps ids unique", () => {
    expect(buildDemoData(today)).toEqual(data);
    const ids = [...data.workouts, ...data.meals].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("counts volume from working sets only and progresses over time", () => {
    const first = data.workouts[0];
    const working = first.exercises.flatMap((e) => e.sets).filter((s) => s.setType !== "warmup");
    expect(first.totalVolume).toBe(working.reduce((sum, s) => sum + s.weight * s.reps, 0));
    const bench = (w: (typeof data.workouts)[number]) =>
      w.exercises.find((e) => e.exerciseName === "Barbell Bench Press")?.sets[1].weight;
    const benches = data.workouts.map(bench).filter((w) => w !== undefined);
    expect(benches.at(-1)!).toBeGreaterThan(benches[0]!);
  });
});
