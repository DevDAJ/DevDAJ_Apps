import { describe, expect, it } from "vite-plus/test";
import { computeNutritionRecap } from "./nutritionRecap";
import { dayKey } from "./streak";
import type { Meal, Workout } from "./types";

const now = new Date(2026, 11, 18, 15, 0);
const at = (daysAgo: number) => new Date(2026, 11, 18 - daysAgo, 12, 0).toISOString();
const meal = (daysAgo: number, calories: number, protein = 0): Meal => ({
  id: `m${daysAgo}-${calories}`,
  date: at(daysAgo),
  name: "Meal",
  calories,
  protein,
  carbs: 0,
  fat: 0,
});

describe("computeNutritionRecap", () => {
  it("counts today's meals", () => {
    const recap = computeNutritionRecap([meal(0, 739, 67)], {}, [], now);
    expect(recap.avgCals).toBe(739);
    expect(recap.avgProtein).toBe(67);
  });

  it("averages over days with meals and ignores days outside the window", () => {
    const recap = computeNutritionRecap(
      [meal(0, 500), meal(0, 500), meal(3, 2000), meal(7, 9999)],
      {},
      [],
      now,
    );
    expect(recap.avgCals).toBe(1500);
  });

  it("sums water and sessions inside the window only", () => {
    const water = {
      [dayKey(new Date(at(0)))]: 750,
      [dayKey(new Date(at(6)))]: 250,
      [dayKey(new Date(at(7)))]: 999,
    };
    const workouts = [{ date: at(1) }, { date: at(8) }] as Workout[];
    const recap = computeNutritionRecap([], water, workouts, now);
    expect(recap.waterMl).toBe(1000);
    expect(recap.sessions).toBe(1);
    expect(recap.avgCals).toBe(0);
  });
});
