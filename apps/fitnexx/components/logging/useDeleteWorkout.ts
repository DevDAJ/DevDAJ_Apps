import { ACTION_TOAST_MS, useToast } from "../shared/Toast";
import { storage } from "../../lib/storage";
import { useAppStore } from "../../lib/store";
import type { Workout } from "../../lib/types";

/**
 * Hides a workout at once and deletes it when the Undo toast runs out.
 * shortcut: if the app is killed inside the undo window the workout survives; safe, never loses data.
 */
export function useDeleteWorkout() {
  const toast = useToast();
  return (workout: Workout) => {
    useAppStore.setState((s) => ({ workouts: s.workouts.filter((w) => w.id !== workout.id) }));
    const timer = setTimeout(
      () => void useAppStore.getState().deleteWorkout(workout.id),
      ACTION_TOAST_MS,
    );
    toast.showToast("Workout deleted", "info", {
      label: "Undo",
      onPress: () => {
        clearTimeout(timer);
        void storage.getWorkouts().then((workouts) => useAppStore.setState({ workouts }));
      },
    });
  };
}
