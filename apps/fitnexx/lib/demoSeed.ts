import { dayKey } from "./streak";
import type { SharedSnapshot } from "./sharedData";
import type { BodyMetrics, Meal, Workout, WorkoutSet } from "./types";

const DAYS = 90;

const SPLITS: { title: string; lifts: [name: string, startKg: number][] }[] = [
  {
    title: "Push",
    lifts: [
      ["Barbell Bench Press", 70],
      ["Overhead Press", 42.5],
      ["Incline Dumbbell Press", 24],
      ["Lateral Raise", 8],
      ["Tricep Pushdown", 25],
    ],
  },
  {
    title: "Pull",
    lifts: [
      ["Deadlift", 120],
      ["Lat Pulldown", 55],
      ["Barbell Row", 60],
      ["Face Pull", 20],
      ["Barbell Curl", 27.5],
    ],
  },
  {
    title: "Legs",
    lifts: [
      ["Barbell Squat", 90],
      ["Romanian Deadlift", 80],
      ["Leg Press", 160],
      ["Leg Curl", 40],
      ["Calf Raise", 60],
    ],
  },
];

const MEALS: [name: string, kcal: number, protein: number, carbs: number, fat: number][] = [
  ["Oats with berries and whey", 520, 38, 68, 11],
  ["Greek yogurt and granola", 410, 27, 52, 10],
  ["Chicken rice bowl", 680, 52, 78, 15],
  ["Salmon, potatoes and greens", 720, 45, 60, 30],
  ["Beef chili", 640, 48, 55, 24],
  ["Tofu stir fry with noodles", 590, 30, 75, 18],
  ["Protein shake and banana", 310, 32, 38, 4],
  ["Turkey sandwich", 480, 35, 50, 14],
];

/** Small seeded PRNG so the demo log is the same on every fresh demo install. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number, step: number) => Math.round(value / step) * step;

/** About 90 days of plausible workouts, meals, weigh-ins and water, ending yesterday. */
export function buildDemoData(today: Date, seed = 42): SharedSnapshot {
  const rand = mulberry32(seed);
  const workouts: Workout[] = [];
  const meals: Meal[] = [];
  const bodyMetrics: BodyMetrics[] = [];
  const waterLog: Record<string, number> = {};
  const best = new Map<string, number>();
  let session = 0;

  for (let ago = DAYS; ago >= 1; ago--) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
    const key = dayKey(day);
    const at = (hour: number) =>
      new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour).toISOString();
    const progress = 1 - ago / DAYS;

    // Five sessions a week (rest Thursday and Sunday) so streaks and weekly stats look lived in.
    if (day.getDay() !== 0 && day.getDay() !== 4) {
      const split = SPLITS[session % SPLITS.length];
      session++;
      const exercises = split.lifts.map(([exerciseName, startKg]) => {
        const top = round(startKg * (1 + 0.15 * progress), 2.5);
        const isPr = top > (best.get(exerciseName) ?? top);
        best.set(exerciseName, Math.max(top, best.get(exerciseName) ?? 0));
        const sets: WorkoutSet[] = [
          { weight: round(top * 0.5, 2.5), reps: 10, setType: "warmup" },
          ...[0, 1, 2].map((i): WorkoutSet => ({
            weight: top,
            reps: 8 - i + Math.floor(rand() * 3),
            rpe: 7 + i,
            setType: "normal",
            ...(isPr && i === 0 ? { isPr: true, prTypes: ["weight" as const] } : {}),
          })),
        ];
        return { exerciseName, sets };
      });
      workouts.push({
        id: `demo-workout-${key}`,
        date: at(18),
        title: split.title,
        exercises,
        duration: (50 + Math.floor(rand() * 25)) * 60, // seconds
        totalVolume: exercises
          .flatMap((e) => e.sets)
          .filter((s) => s.setType !== "warmup")
          .reduce((sum, s) => sum + s.weight * s.reps, 0),
      });
    }

    [8, 13, 19, 16].slice(0, rand() > 0.5 ? 4 : 3).forEach((hour, i) => {
      const [name, calories, protein, carbs, fat] = MEALS[Math.floor(rand() * MEALS.length)];
      meals.push({
        id: `demo-meal-${key}-${i}`,
        date: at(hour),
        name,
        calories,
        protein,
        carbs,
        fat,
      });
    });

    waterLog[key] = round(1500 + rand() * 1500, 250);

    if (ago % 7 === 0) {
      bodyMetrics.push({
        date: at(7),
        weight: Math.round((84 - 3.5 * progress + rand() * 0.6) * 10) / 10,
        height: 180,
        age: 30,
        sex: "male",
        targetWeight: 78,
        activityLevel: "moderate",
      });
    }
  }

  return { workouts, meals, bodyMetrics, waterLog, weightUnit: "kg", dailyCalorieGoal: 2400 };
}
