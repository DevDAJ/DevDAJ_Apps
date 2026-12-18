export const MUSCLES = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Forearms",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Abs",
  "Obliques",
  "Traps",
  "Rear Delts",
] as const;

export type Muscle = (typeof MUSCLES)[number];

const DARK_MUSCLE_COLORS: Record<string, string> = {
  Chest: "#ef4444",
  Back: "#3b82f6",
  Shoulders: "#f59e0b",
  Biceps: "#10b981",
  Triceps: "#8b5cf6",
  Forearms: "#6b7280",
  Quads: "#ec4899",
  Hamstrings: "#f97316",
  Glutes: "#14b8a6",
  Calves: "#a855f7",
  Abs: "#06b6d4",
  Obliques: "#84cc16",
  Traps: "#e11d48",
  "Rear Delts": "#0ea5e9",
};

// One shade deeper per hue, so each muscle keeps its colour but reads on the light palette.
const LIGHT_MUSCLE_COLORS: Record<string, string> = {
  Chest: "#dc2626",
  Back: "#2563eb",
  Shoulders: "#d97706",
  Biceps: "#059669",
  Triceps: "#7c3aed",
  Forearms: "#4b5563",
  Quads: "#db2777",
  Hamstrings: "#ea580c",
  Glutes: "#0d9488",
  Calves: "#9333ea",
  Abs: "#0891b2",
  Obliques: "#65a30d",
  Traps: "#be123c",
  "Rear Delts": "#0284c7",
};

/** Active muscle colours, swapped in place with the app palette; read them while rendering. */
export const MUSCLE_COLORS: Record<string, string> = { ...DARK_MUSCLE_COLORS };

export function applyMuscleColors(scheme: "light" | "dark"): void {
  Object.assign(MUSCLE_COLORS, scheme === "dark" ? DARK_MUSCLE_COLORS : LIGHT_MUSCLE_COLORS);
}
