import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SessionCard } from "../components/logging/SessionCard";
import { useDeleteWorkout } from "../components/logging/useDeleteWorkout";
import { ScreenTitle } from "../components/shared/ui";
import { useAppStore } from "../lib/store";
import { plural } from "../lib/format";
import { colors, fontSizes, spacing } from "../lib/theme";

export default function AllWorkoutsScreen() {
  const insets = useSafeAreaInsets();
  const workouts = useAppStore((s) => s.workouts);
  const router = useRouter();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const deleteWithUndo = useDeleteWorkout();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: spacing.screen,
        paddingBottom: 100,
        gap: 10,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          marginBottom: 4,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={{ minHeight: 44, justifyContent: "center", padding: 4 }}
        >
          <Text style={{ color: colors.brand, fontSize: fontSizes.md }}>&larr; Back</Text>
        </TouchableOpacity>
        <ScreenTitle>All Workouts</ScreenTitle>
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 13, marginBottom: 4 }}>
        {plural(workouts.length, "workout")} logged
      </Text>

      {workouts.map((workout, wi) => {
        const isExpanded = expandedId === workout.id;
        // Same comparison as the Workouts tab: the last earlier session with the same title.
        const prevWorkout = workouts.slice(wi + 1).find((w) => w.title === workout.title) ?? null;
        return (
          <SessionCard
            key={workout.id}
            workout={workout}
            prevWorkout={prevWorkout}
            isExpanded={isExpanded}
            onToggle={() => setExpandedId(isExpanded ? null : workout.id)}
            onExercisePress={(name) => router.push(`/exercise/${encodeURIComponent(name)}`)}
            onEdit={() => router.navigate({ pathname: "/logging", params: { edit: workout.id } })}
            onDelete={() => deleteWithUndo(workout)}
          />
        );
      })}
    </ScrollView>
  );
}
