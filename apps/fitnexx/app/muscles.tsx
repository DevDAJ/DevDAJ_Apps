import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TIER_HINT } from "../components/muscle/MuscleDetail";
import { HintedLabel } from "../components/shared/InfoHint";
import { Card, ScreenTitle } from "../components/shared/ui";
import { MUSCLE_COLORS } from "../constants/muscles";
import {
  computeMuscleAchievements,
  type MuscleAchievement,
} from "../lib/analysis/muscleAchievement";
import { withoutCardio } from "../lib/cardio";
import { plural } from "../lib/format";
import { useAppStore } from "../lib/store";
import { colors, spacing } from "../lib/theme";

export default function AllMusclesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const workouts = useAppStore((s) => s.workouts);
  const [achievements, setAchievements] = useState<MuscleAchievement[]>([]);

  useEffect(() => {
    void computeMuscleAchievements(withoutCardio(workouts)).then(setAchievements);
  }, [workouts]);

  const sorted = useMemo(
    () => [...achievements].sort((a, b) => b.lifetimeSets - a.lifetimeSets),
    [achievements],
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: spacing.screen,
        paddingBottom: 100,
        gap: 12,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={{ minWidth: 44, minHeight: 44, justifyContent: "center" }}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <ScreenTitle>All muscles</ScreenTitle>
      </View>

      <Card>
        <HintedLabel title="Muscle levels" hint={TIER_HINT} />
        {sorted.map((ach, i) => (
          <View
            key={ach.muscle}
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingVertical: 12,
              borderBottomWidth: i === sorted.length - 1 ? 0 : 1,
              borderBottomColor: colors.border,
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: MUSCLE_COLORS[ach.muscle],
                marginRight: 10,
              }}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
                {ach.muscle}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                {plural(ach.lifetimeSets, "set")}
              </Text>
            </View>
            <Text style={{ fontSize: 16, marginRight: 8 }}>{ach.tierIcon}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{ach.tierName}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}
