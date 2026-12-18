import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { useAppStore } from "../../lib/store";
import { dayKey } from "../../lib/streak";
import { colors, fontSizes, spacing } from "../../lib/theme";
import { AppButton, Card } from "../shared/ui";

function TodayRow({
  title,
  status,
  action,
  actionLabel,
  onPress,
}: {
  title: string;
  status: string;
  action: string;
  actionLabel: string;
  onPress: () => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: fontSizes.md, fontWeight: "700" }}>
          {title}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: fontSizes.sm, marginTop: 2 }}>
          {status}
        </Text>
      </View>
      <AppButton
        variant="secondary"
        accessibilityLabel={actionLabel}
        onPress={onPress}
        style={{ minHeight: 48, paddingHorizontal: spacing.lg }}
      >
        {action}
      </AppButton>
    </View>
  );
}

/** The day's two everyday tasks, workout and food, each with its next action. */
export function TodayCard() {
  const router = useRouter();
  const workouts = useAppStore((s) => s.workouts);
  const meals = useAppStore((s) => s.meals);
  const goal = useAppStore((s) => s.dailyCalorieGoal);
  const schedule = useAppStore((s) => s.schedule);

  const today = dayKey(new Date());
  const doneToday = workouts
    .filter((w) => dayKey(new Date(w.date)) === today)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const planned = schedule?.days.find((d) => d.dayOfWeek === new Date().getDay());

  const workout = doneToday
    ? { status: `Done: ${doneToday.title}`, action: "Log another", label: "Log another workout" }
    : planned
      ? { status: `Planned: ${planned.label}`, action: "Start", label: "Start today's workout" }
      : { status: "Nothing planned", action: "Log workout", label: "Log a workout" };

  const todayCals = Math.round(
    meals.filter((m) => dayKey(new Date(m.date)) === today).reduce((a, m) => a + m.calories, 0),
  );
  const food = !goal
    ? `${todayCals} kcal today`
    : todayCals > goal
      ? `${todayCals - goal} kcal over goal`
      : `${goal - todayCals} kcal left of ${goal}`;

  return (
    <Card style={{ gap: spacing.md }}>
      <TodayRow
        title="Workout"
        status={workout.status}
        action={workout.action}
        actionLabel={workout.label}
        onPress={() => router.push("/logging")}
      />
      <View style={{ height: 1, backgroundColor: colors.border }} />
      <TodayRow
        title="Food"
        status={food}
        action="Log meal"
        actionLabel="Log a meal"
        onPress={() => router.push("/meals")}
      />
    </Card>
  );
}
