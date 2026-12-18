import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { KEYS } from "../../lib/backupSchema";
import { Text, View } from "react-native";
import { colors, fontSizes, spacing } from "../../lib/theme";
import { AppButton } from "../shared/ui";

export const REST_PRESETS = [60, 90, 120, 180];

/** Rest countdown owned by the logging screen; keeps an end time so it stays right after backgrounding. */
export function useRestTimer() {
  const [duration, setDuration] = useState(90);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [restored, setRestored] = useState(false);

  // Restores the preset and any countdown still running, so closing the app does not reset rest.
  useEffect(() => {
    AsyncStorage.getItem(KEYS.REST_TIMER)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as {
          duration?: number;
          endsAt?: number | null;
          total?: number;
        };
        if (typeof saved.duration === "number") setDuration(saved.duration);
        if (typeof saved.endsAt === "number" && saved.endsAt > Date.now()) {
          setEndsAt(saved.endsAt);
          setTotal(saved.total ?? 0);
        }
      })
      .catch(() => {})
      .finally(() => setRestored(true));
  }, []);

  useEffect(() => {
    if (!restored) return;
    void AsyncStorage.setItem(KEYS.REST_TIMER, JSON.stringify({ duration, endsAt, total }));
  }, [restored, duration, endsAt, total]);

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setEndsAt(null);
      }
    }, 250);
    return () => clearInterval(id);
  }, [endsAt]);

  return {
    remaining: endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000)),
    running: endsAt !== null,
    endsAt,
    duration,
    total,
    setDuration,
    start: () => {
      const t = Date.now();
      setNow(t);
      setTotal(duration);
      setEndsAt(t + duration * 1000);
    },
    skip: () => setEndsAt(null),
    add: (sec: number) => {
      setEndsAt((e) => (e === null ? e : e + sec * 1000));
      setTotal((x) => Math.max(1, x + sec));
    },
  };
}

export type RestTimerState = ReturnType<typeof useRestTimer>;

/** Slim bar shown above the Finish bar while resting; hidden when idle. */
export function RestTimer({ timer }: { timer: RestTimerState }) {
  if (!timer.running) return null;
  const minutes = Math.floor(timer.remaining / 60);
  const seconds = timer.remaining % 60;
  const progress = timer.total > 0 ? Math.min(1, timer.remaining / timer.total) : 0;

  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
      }}
    >
      <View style={{ height: 2, backgroundColor: colors.border }}>
        <View style={{ height: 2, width: `${progress * 100}%`, backgroundColor: colors.brand }} />
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: spacing.screen,
          gap: spacing.xs,
        }}
      >
        <Text
          accessibilityLiveRegion="polite"
          style={{
            flex: 1,
            color: timer.remaining <= 10 ? colors.warning : colors.text,
            fontSize: fontSizes.md,
            fontWeight: "700",
            fontVariant: ["tabular-nums"],
          }}
        >
          Rest {minutes}:{seconds.toString().padStart(2, "0")}
        </Text>
        {[
          { label: "−15s", a11y: "Rest 15 seconds less", onPress: () => timer.add(-15) },
          { label: "+15s", a11y: "Rest 15 seconds more", onPress: () => timer.add(15) },
          { label: "Skip", a11y: "Skip rest", onPress: timer.skip },
        ].map((b) => (
          <AppButton
            key={b.label}
            variant="ghost"
            accessibilityLabel={b.a11y}
            onPress={b.onPress}
            style={{ minHeight: 44, paddingHorizontal: spacing.sm }}
          >
            <Text style={{ color: colors.brand, fontSize: fontSizes.sm, fontWeight: "700" }}>
              {b.label}
            </Text>
          </AppButton>
        ))}
      </View>
    </View>
  );
}
