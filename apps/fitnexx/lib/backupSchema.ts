export const KEYS = {
  WORKOUTS: "fitnexx_workouts",
  TEMPLATES: "fitnexx_templates",
  WEIGHT_UNIT: "fitnexx_weight_unit",
  SCHEDULE: "fitnexx_schedule",
  MEALS: "fitnexx_meals",
  MEAL_TEMPLATES: "fitnexx_meal_templates",
  BODY_METRICS: "fitnexx_body_metrics",
  GYMS: "fitnexx_gyms",
  METRICS_REMINDER: "fitnexx_metrics_reminder",
  DAILY_CALORIE_GOAL: "fitnexx_daily_calorie_goal",
  WATER: "fitnexx_water",
  REMINDERS: "fitnexx_habit_reminders",
  PRO: "fitnexx_pro",
  AI_SETTINGS: "fitnexx_ai_settings",
  AI_USAGE: "fitnexx_ai_usage",
  SYNC_TOKEN: "fitnexx_sync_token",
  SYNC_PEER: "fitnexx_sync_peer",
  SYNC_TOMBSTONES: "fitnexx_sync_tombstones",
  // Device-local only. Never include in backups or peer sync.
  FOOD_ANALYSIS_JOBS: "fitnexx_food_analysis_jobs",
  // Device-local meal photo file paths. Never include in backups or peer sync.
  MEAL_PHOTOS: "fitnexx_meal_photos",
  MEAL_PHOTOS_MIGRATED: "fitnexx_meal_photos_migrated",
  // Device-local display preference.
  TIME_FORMAT: "fitnexx_time_format",
  // Device-local display preference.
  APPEARANCE: "fitnexx_appearance",
  // Device-local in-progress workout draft. Never include in backups or peer sync.
  ACTIVE_WORKOUT: "fitnexx_active_workout",
  // Device-local rest timer (preset and running countdown). Never include in backups or peer sync.
  REST_TIMER: "fitnexx_rest_timer",
} as const;

const SCHEMA: Record<string, (v: unknown) => boolean> = {
  [KEYS.WORKOUTS]: Array.isArray,
  [KEYS.TEMPLATES]: Array.isArray,
  [KEYS.WEIGHT_UNIT]: (v) => v === "kg" || v === "lbs",
  [KEYS.SCHEDULE]: (v) => v === null || (typeof v === "object" && v !== null),
  [KEYS.MEALS]: Array.isArray,
  [KEYS.MEAL_TEMPLATES]: Array.isArray,
  [KEYS.BODY_METRICS]: Array.isArray,
  [KEYS.GYMS]: Array.isArray,
  [KEYS.METRICS_REMINDER]: (v) => v === null || typeof v === "object",
  [KEYS.DAILY_CALORIE_GOAL]: (v) => v === null || typeof v === "number",
  [KEYS.WATER]: (v) => typeof v === "object" && v !== null,
  [KEYS.REMINDERS]: (v) => typeof v === "object" && v !== null,
  [KEYS.PRO]: (v) => typeof v === "boolean",
};

/** Private AsyncStorage settings that travel in a backup's sealed `extra`. */
export const EXTRA_KEYS = [
  KEYS.TEMPLATES,
  KEYS.MEAL_TEMPLATES,
  KEYS.SCHEDULE,
  KEYS.GYMS,
  KEYS.METRICS_REMINDER,
  KEYS.REMINDERS,
] as const;

/** True when a parsed JSON value matches the schema for `key`. */
export function isValidKeyedValue(key: string, value: unknown): boolean {
  const valid = SCHEMA[key];
  return valid ? valid(value) : false;
}

/** Validates the sealed `extra` from a backup and returns the raw AsyncStorage pairs to write. */
export function parseBackupExtra(extra: unknown): [string, string][] {
  if (typeof extra !== "object" || extra === null || Array.isArray(extra)) {
    throw new Error("The backup's settings are damaged.");
  }
  const raw = extra as Record<string, unknown>;
  const entries: [string, string][] = [];
  for (const key of EXTRA_KEYS) {
    if (!(key in raw)) continue;
    const value = raw[key];
    if (typeof value !== "string") throw new Error("The backup's settings are damaged.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new Error("The backup's settings are damaged.");
    }
    if (!isValidKeyedValue(key, parsed)) throw new Error("The backup's settings are damaged.");
    entries.push([key, value]);
  }
  return entries;
}

export function parseImport(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  const backup = parsed as { version?: unknown; data?: unknown } | null;
  if (!backup || backup.version !== 1 || typeof backup.data !== "object" || backup.data === null) {
    throw new Error("This is not a Fitnexx backup file.");
  }
  const data = backup.data as Record<string, unknown>;
  for (const [key, valid] of Object.entries(SCHEMA)) {
    if (!(key in data) || !valid(data[key])) {
      throw new Error(`Missing or invalid field: ${key}`);
    }
  }
  return data;
}
