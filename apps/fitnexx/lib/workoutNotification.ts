import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { ensureNotificationPermission, WORKOUT_NOTIFICATION_PREFIX } from "./notifications";

const ACTIVE_ID = `${WORKOUT_NOTIFICATION_PREFIX}active`;
const REST_ID = `${WORKOUT_NOTIFICATION_PREFIX}rest`;
const ACTIVE_CHANNEL = "workout-active";
const REST_CHANNEL = "workout-rest";
const LOGGING_URL = "/logging";

let setupDone = false;
let permissionAsked = false;

async function ready(): Promise<boolean> {
  if (!permissionAsked) {
    permissionAsked = true;
    await ensureNotificationPermission();
  }
  if (!(await Notifications.getPermissionsAsync()).granted) return false;
  if (!setupDone && Platform.OS === "android") {
    // Low importance: the ongoing notification updates silently.
    await Notifications.setNotificationChannelAsync(ACTIVE_CHANNEL, {
      name: "Active workout",
      importance: Notifications.AndroidImportance.LOW,
    });
    await Notifications.setNotificationChannelAsync(REST_CHANNEL, {
      name: "Rest timer",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  setupDone = true;
  return true;
}

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/**
 * Shows the ongoing "workout in progress" notification (Android) and schedules the
 * "rest over" alert for the running rest countdown, replacing earlier ones.
 * shortcut: the body shows start and rest-end clock times, not a live ticking timer; a live
 * chronometer needs a native notification module.
 */
export async function showWorkoutNotification(
  startTime: number,
  restEndsAt: number | null,
): Promise<void> {
  if (!(await ready())) return;
  if (Platform.OS === "android") {
    const rest = restEndsAt ? ` · Resting until ${clock(restEndsAt)}` : "";
    await Notifications.scheduleNotificationAsync({
      identifier: ACTIVE_ID,
      content: {
        title: "Workout in progress",
        body: `Started ${clock(startTime)}${rest}. Tap to continue.`,
        sticky: true,
        autoDismiss: false,
        data: { url: LOGGING_URL },
      },
      trigger: { channelId: ACTIVE_CHANNEL },
    });
  }
  await Notifications.cancelScheduledNotificationAsync(REST_ID);
  if (restEndsAt && restEndsAt > Date.now()) {
    await Notifications.scheduleNotificationAsync({
      identifier: REST_ID,
      content: { title: "Rest over", body: "Time for your next set.", data: { url: LOGGING_URL } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: restEndsAt,
        channelId: REST_CHANNEL,
      },
    });
  }
}

export async function clearWorkoutNotification(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REST_ID);
  await Notifications.dismissNotificationAsync(ACTIVE_ID);
  await Notifications.dismissNotificationAsync(REST_ID);
}
