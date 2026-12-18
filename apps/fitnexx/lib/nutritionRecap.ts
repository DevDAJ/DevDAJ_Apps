import { dayKey } from "./streak";
import type { Meal, Workout } from "./types";

export interface NutritionRecap {
  avgCals: number;
  avgProtein: number;
  waterMl: number;
  sessions: number;
}

/**
 * Today and the 6 days before it. Averages divide by the days that have meals, so an unlogged
 * day does not read as a day of eating nothing.
 */
export function computeNutritionRecap(
  meals: Meal[],
  waterLog: Record<string, number>,
  workouts: Workout[],
  now = new Date(),
): NutritionRecap {
  const windowDays = new Set<string>();
  for (let i = 0; i < 7; i++) {
    // Calendar steps, not 24h steps, so a daylight-saving change cannot skip or repeat a day.
    windowDays.add(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  }
  const inWindow = (date: string) => windowDays.has(dayKey(new Date(date)));

  const weekMeals = meals.filter((m) => inWindow(m.date));
  const mealDays = new Set(weekMeals.map((m) => dayKey(new Date(m.date)))).size || 1;
  return {
    avgCals: Math.round(weekMeals.reduce((a, m) => a + m.calories, 0) / mealDays),
    avgProtein: Math.round(weekMeals.reduce((a, m) => a + m.protein, 0) / mealDays),
    waterMl: Object.entries(waterLog)
      .filter(([day]) => windowDays.has(day))
      .reduce((a, [, ml]) => a + Math.max(0, ml), 0),
    sessions: workouts.filter((w) => inWindow(w.date)).length,
  };
}
