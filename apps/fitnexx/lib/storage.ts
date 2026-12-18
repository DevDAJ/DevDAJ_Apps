import type { AISettings, UsageRecord } from "./ai";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { KEYS } from "./backupSchema";
import { sharedData } from "./database";
import {
  createEmptySyncTombstones,
  EXTRA_SYNC_KEYS,
  type ExtraSyncData,
  mergeSyncExtra,
  parseSyncExtra,
  parseSyncTombstones,
  type TombstoneKey,
} from "./syncProtocol";
import type {
  Appearance,
  BodyMetrics,
  Gym,
  HabitReminders,
  Meal,
  MealTemplate,
  MetricsReminder,
  Schedule,
  TimeFormat,
  WeightUnit,
  Workout,
  WorkoutTemplate,
} from "./types";

let settingsLock: Promise<void> = Promise.resolve();

/** Serializes local setting mutations and sync merges so they do not overwrite each other. */
export function withSettingsLock<T>(task: () => Promise<T>): Promise<T> {
  const operation = settingsLock.then(task);
  settingsLock = operation.then(
    () => undefined,
    () => undefined,
  );
  return operation;
}

async function readExtraSync(): Promise<ExtraSyncData> {
  const entries = await AsyncStorage.multiGet([...EXTRA_SYNC_KEYS]);
  const extra = {} as ExtraSyncData;
  for (const [key, value] of entries) {
    extra[key as (typeof EXTRA_SYNC_KEYS)[number]] = value ? JSON.parse(value) : defaultExtra(key);
  }
  return extra;
}

function defaultExtra(key: string): unknown {
  if (key === KEYS.SCHEDULE) return null;
  if (key === KEYS.SYNC_TOMBSTONES) return createEmptySyncTombstones();
  return [];
}

async function readMealPhotoMap(): Promise<Record<string, string>> {
  const raw = await AsyncStorage.getItem(KEYS.MEAL_PHOTOS);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] =>
          typeof entry[0] === "string" && typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

async function writeMealPhotoMap(photos: Record<string, string>): Promise<void> {
  await AsyncStorage.setItem(KEYS.MEAL_PHOTOS, JSON.stringify(photos));
}

async function migrateMealPhotoPaths(meals: Meal[]): Promise<Record<string, string>> {
  const migrated = await AsyncStorage.getItem(KEYS.MEAL_PHOTOS_MIGRATED);
  const photos = await readMealPhotoMap();
  if (migrated === "true") return photos;

  let changed = false;
  for (const meal of meals) {
    const uri = meal.imageUri;
    if (!uri || photos[meal.id]) continue;
    try {
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) {
        photos[meal.id] = uri;
        changed = true;
      }
    } catch {
      // Missing or unreadable local file: do not keep a broken path.
    }
  }
  if (changed) await writeMealPhotoMap(photos);
  await AsyncStorage.setItem(KEYS.MEAL_PHOTOS_MIGRATED, "true");
  return photos;
}

function stripMealImageUri(meal: Meal): Meal {
  const { imageUri: _imageUri, ...rest } = meal;
  return rest;
}

/** Records a deletion for LAN sync, then deletes the row from SQLite. */
async function deleteSharedWithTombstone(
  key: typeof KEYS.WORKOUTS | typeof KEYS.MEALS,
  id: string,
  remove: (id: string) => Promise<void>,
): Promise<void> {
  return withSettingsLock(async () => {
    const raw = await AsyncStorage.getItem(KEYS.SYNC_TOMBSTONES);
    const tombstones = raw ? parseSyncTombstones(JSON.parse(raw)) : createEmptySyncTombstones();
    tombstones[key] = [...new Set([...tombstones[key], id])];
    await AsyncStorage.setItem(KEYS.SYNC_TOMBSTONES, JSON.stringify(tombstones));
    await remove(id);
  });
}

/** AsyncStorage-backed (private) data: remove the item and record a tombstone together. */
async function deleteWithTombstone(
  key: Exclude<TombstoneKey, typeof KEYS.WORKOUTS | typeof KEYS.MEALS>,
  id?: string,
): Promise<void> {
  return withSettingsLock(async () => {
    const [[, rawValue], [, rawTombstones]] = await AsyncStorage.multiGet([
      key,
      KEYS.SYNC_TOMBSTONES,
    ]);
    const value = rawValue ? JSON.parse(rawValue) : key === KEYS.SCHEDULE ? null : [];
    const deletedId = id ?? value?.id;
    if (!deletedId) return;
    const tombstones = rawTombstones
      ? parseSyncTombstones(JSON.parse(rawTombstones))
      : createEmptySyncTombstones();
    tombstones[key] = [...new Set([...tombstones[key], deletedId])];
    await AsyncStorage.multiSet([
      [
        key,
        JSON.stringify(
          key === KEYS.SCHEDULE
            ? null
            : value.filter((item: { id: string }) => item.id !== deletedId),
        ),
      ],
      [KEYS.SYNC_TOMBSTONES, JSON.stringify(tombstones)],
    ]);
  });
}

export const storage = {
  // Shared with other DevDAJ apps (SQLite, see sharedData.ts).
  getWorkouts: (): Promise<Workout[]> => sharedData.getWorkouts(),
  saveWorkout: (workout: Workout): Promise<void> => sharedData.saveWorkout(workout),
  deleteWorkout: (id: string): Promise<void> =>
    deleteSharedWithTombstone(KEYS.WORKOUTS, id, sharedData.deleteWorkout),

  async getTemplates(): Promise<WorkoutTemplate[]> {
    const raw = await AsyncStorage.getItem(KEYS.TEMPLATES);
    return raw ? JSON.parse(raw) : [];
  },

  async saveTemplate(template: WorkoutTemplate): Promise<void> {
    return withSettingsLock(async () => {
      const templates = await this.getTemplates();
      const idx = templates.findIndex((t) => t.id === template.id);
      const next = { ...template, updatedAt: new Date().toISOString() };
      if (idx >= 0) {
        templates[idx] = next;
      } else {
        templates.push(next);
      }
      await AsyncStorage.setItem(KEYS.TEMPLATES, JSON.stringify(templates));
    });
  },

  async deleteTemplate(id: string): Promise<void> {
    await deleteWithTombstone(KEYS.TEMPLATES, id);
  },

  getWeightUnit: (): Promise<WeightUnit> => sharedData.getWeightUnit(),
  setWeightUnit: (unit: WeightUnit): Promise<void> => sharedData.setWeightUnit(unit),

  async getTimeFormat(): Promise<TimeFormat> {
    const raw = await AsyncStorage.getItem(KEYS.TIME_FORMAT);
    return raw === "12h" || raw === "24h" || raw === "auto" ? raw : "auto";
  },

  async setTimeFormat(format: TimeFormat): Promise<void> {
    await AsyncStorage.setItem(KEYS.TIME_FORMAT, format);
  },

  async getAppearance(): Promise<Appearance> {
    const raw = await AsyncStorage.getItem(KEYS.APPEARANCE);
    return raw === "light" || raw === "dark" ? raw : "system";
  },

  async setAppearance(appearance: Appearance): Promise<void> {
    await AsyncStorage.setItem(KEYS.APPEARANCE, appearance);
  },

  async getSchedule(): Promise<Schedule | null> {
    const raw = await AsyncStorage.getItem(KEYS.SCHEDULE);
    return raw ? JSON.parse(raw) : null;
  },

  async saveSchedule(schedule: Schedule): Promise<void> {
    return withSettingsLock(async () => {
      await AsyncStorage.setItem(
        KEYS.SCHEDULE,
        JSON.stringify({ ...schedule, updatedAt: new Date().toISOString() }),
      );
    });
  },

  async deleteSchedule(): Promise<void> {
    await deleteWithTombstone(KEYS.SCHEDULE);
  },

  async getMeals(): Promise<Meal[]> {
    const meals = await sharedData.getMeals();
    const photos = await migrateMealPhotoPaths(meals);
    return meals.map((meal) => ({ ...meal, imageUri: photos[meal.id] }));
  },
  async saveMeal(meal: Meal): Promise<void> {
    return withSettingsLock(async () => {
      const photos = await readMealPhotoMap();
      if (meal.imageUri) photos[meal.id] = meal.imageUri;
      else delete photos[meal.id];
      await writeMealPhotoMap(photos);
      await sharedData.saveMeal(stripMealImageUri(meal));
    });
  },
  deleteMeal: (id: string): Promise<void> =>
    deleteSharedWithTombstone(KEYS.MEALS, id, async (mealId) => {
      const photos = await readMealPhotoMap();
      if (mealId in photos) {
        delete photos[mealId];
        await writeMealPhotoMap(photos);
      }
      await sharedData.deleteMeal(mealId);
    }),
  async updateMeal(id: string, updates: Partial<Meal>): Promise<void> {
    if ("imageUri" in updates) {
      return withSettingsLock(async () => {
        const photos = await readMealPhotoMap();
        if (updates.imageUri) photos[id] = updates.imageUri;
        else delete photos[id];
        await writeMealPhotoMap(photos);
        const { imageUri: _imageUri, ...rest } = updates;
        if (Object.keys(rest).length > 0) {
          await sharedData.updateMeal(id, rest);
        }
      });
    }
    await sharedData.updateMeal(id, updates);
  },

  async getMealTemplates(): Promise<MealTemplate[]> {
    const raw = await AsyncStorage.getItem(KEYS.MEAL_TEMPLATES);
    return raw ? JSON.parse(raw) : [];
  },

  async saveMealTemplate(template: MealTemplate): Promise<void> {
    return withSettingsLock(async () => {
      const templates = await this.getMealTemplates();
      const idx = templates.findIndex((t) => t.id === template.id);
      const next = { ...template, updatedAt: new Date().toISOString() };
      if (idx >= 0) {
        templates[idx] = next;
      } else {
        templates.push(next);
      }
      await AsyncStorage.setItem(KEYS.MEAL_TEMPLATES, JSON.stringify(templates));
    });
  },

  async deleteMealTemplate(id: string): Promise<void> {
    await deleteWithTombstone(KEYS.MEAL_TEMPLATES, id);
  },

  getBodyMetrics: (): Promise<BodyMetrics[]> => sharedData.getBodyMetrics(),
  saveBodyMetrics: (metrics: BodyMetrics): Promise<void> => sharedData.saveBodyMetrics(metrics),
  deleteBodyMetrics: async (date: string): Promise<void> => {
    await sharedData.deleteBodyMetrics(date);
  },

  async getGyms(): Promise<Gym[]> {
    const raw = await AsyncStorage.getItem(KEYS.GYMS);
    return raw ? JSON.parse(raw) : [];
  },

  async saveGym(gym: Gym): Promise<void> {
    return withSettingsLock(async () => {
      const gyms = await this.getGyms();
      const idx = gyms.findIndex((g) => g.id === gym.id);
      const next = { ...gym, updatedAt: new Date().toISOString() };
      if (idx >= 0) {
        gyms[idx] = next;
      } else {
        gyms.push(next);
      }
      await AsyncStorage.setItem(KEYS.GYMS, JSON.stringify(gyms));
    });
  },

  async deleteGym(id: string): Promise<void> {
    await deleteWithTombstone(KEYS.GYMS, id);
  },

  async getMetricsReminder(): Promise<MetricsReminder | null> {
    const raw = await AsyncStorage.getItem(KEYS.METRICS_REMINDER);
    return raw ? JSON.parse(raw) : null;
  },

  async setMetricsReminder(reminder: MetricsReminder): Promise<void> {
    await AsyncStorage.setItem(KEYS.METRICS_REMINDER, JSON.stringify(reminder));
  },

  getDailyCalorieGoal: (): Promise<number | null> => sharedData.getDailyCalorieGoal(),
  setDailyCalorieGoal: (goal: number | null): Promise<void> => sharedData.setDailyCalorieGoal(goal),
  getWaterLog: (): Promise<Record<string, number>> => sharedData.getWaterLog(),
  saveWaterLog: (log: Record<string, number>): Promise<void> => sharedData.saveWaterLog(log),
  addWater: async (day: string, ml: number): Promise<void> => {
    await sharedData.addWater(day, ml);
  },

  /** Reads the AsyncStorage settings that travel with LAN sync. */
  async getSyncSettings(): Promise<ExtraSyncData> {
    return readExtraSync();
  },

  /** Merges incoming sync settings into local settings under the settings lock. */
  async mergeSyncSettings(incoming: ExtraSyncData): Promise<ExtraSyncData> {
    return withSettingsLock(async () => {
      const local = await readExtraSync();
      const merged = mergeSyncExtra(local, parseSyncExtra(incoming));
      await AsyncStorage.multiSet(
        EXTRA_SYNC_KEYS.map((key) => [key, JSON.stringify(merged[key])] as [string, string]),
      );
      return merged;
    });
  },

  /** Wipes all shared data ("Clear all data"). */
  clearSharedData: (): Promise<void> => sharedData.clearAll(),

  async getHabitReminders(): Promise<HabitReminders | null> {
    const raw = await AsyncStorage.getItem(KEYS.REMINDERS);
    return raw ? (JSON.parse(raw) as HabitReminders) : null;
  },

  async saveHabitReminders(reminders: HabitReminders): Promise<void> {
    await AsyncStorage.setItem(KEYS.REMINDERS, JSON.stringify(reminders));
  },

  async getPro(): Promise<boolean> {
    const raw = await AsyncStorage.getItem(KEYS.PRO);
    return raw === "true";
  },

  async setPro(pro: boolean): Promise<void> {
    await AsyncStorage.setItem(KEYS.PRO, String(pro));
  },

  async getAISettings(): Promise<AISettings> {
    const raw = await AsyncStorage.getItem(KEYS.AI_SETTINGS);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    // Settings saved before the OpenRouter switch hold provider-scoped model
    // ids (no vendor prefix); reset those to the default catalog model.
    if (
      saved &&
      typeof saved === "object" &&
      "model" in saved &&
      typeof saved.model === "string" &&
      saved.model.includes("/")
    ) {
      return { model: saved.model };
    }
    return { model: "openai/gpt-4.1-mini" };
  },

  async saveAISettings(settings: AISettings): Promise<void> {
    await AsyncStorage.setItem(KEYS.AI_SETTINGS, JSON.stringify(settings));
  },

  async getAIUsage(): Promise<UsageRecord[]> {
    const raw = await AsyncStorage.getItem(KEYS.AI_USAGE);
    return raw ? JSON.parse(raw) : [];
  },

  async saveAIUsage(records: UsageRecord[]): Promise<void> {
    await AsyncStorage.setItem(KEYS.AI_USAGE, JSON.stringify(records));
  },

  async getSyncTombstones() {
    const raw = await AsyncStorage.getItem(KEYS.SYNC_TOMBSTONES);
    return raw ? parseSyncTombstones(JSON.parse(raw)) : createEmptySyncTombstones();
  },
};
