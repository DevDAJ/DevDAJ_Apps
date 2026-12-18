import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BodyMap } from "../../components/muscle/BodyMap";
import { MuscleDetail } from "../../components/muscle/MuscleDetail";
import { AppButton, EmptyState, ScreenTitle } from "../../components/shared/ui";
import type { Muscle } from "../../constants/muscles";
import {
  computeMuscleAchievements,
  type MuscleAchievement,
} from "../../lib/analysis/muscleAchievement";
import { computeWeeklySets } from "../../lib/analysis/weeklySets";
import { withoutCardio } from "../../lib/cardio";
import { useAppStore } from "../../lib/store";
import { colors, spacing } from "../../lib/theme";

export default function MuscleAnalysisScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const workouts = useAppStore((s) => s.workouts);
  const strengthWorkouts = useMemo(() => withoutCardio(workouts), [workouts]);
  const weightUnit = useAppStore((s) => s.weightUnit);
  const [selectedMuscle, setSelectedMuscle] = useState<Muscle | null>(null);
  const [achievements, setAchievements] = useState<MuscleAchievement[]>([]);
  const [weeklySetsMap, setWeeklySetsMap] = useState<
    Map<string, { weeklySets: number; hypertrophyScore: number }>
  >(new Map());
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    if (strengthWorkouts.length === 0) return;
    const [ach, ws] = await Promise.all([
      computeMuscleAchievements(strengthWorkouts),
      computeWeeklySets(strengthWorkouts, 30, weightUnit),
    ]);
    setAchievements(ach);
    const map = new Map<string, { weeklySets: number; hypertrophyScore: number }>();
    for (const m of ws)
      map.set(m.muscle, {
        weeklySets: m.weeklySets,
        hypertrophyScore: m.hypertrophyScore,
      });
    setWeeklySetsMap(map);
  }, [strengthWorkouts, weightUnit]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const shown = useMemo(() => {
    if (selectedMuscle) return achievements.find((a) => a.muscle === selectedMuscle) ?? null;
    return achievements.reduce<MuscleAchievement | null>(
      (best, a) => (!best || a.lifetimeSets > best.lifetimeSets ? a : best),
      null,
    );
  }, [selectedMuscle, achievements]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: spacing.screen,
        paddingBottom: 100,
        gap: 12,
      }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />
      }
    >
      <ScreenTitle>Muscles</ScreenTitle>

      {strengthWorkouts.length === 0 ? (
        <EmptyState
          title="No muscle data yet"
          description="Log a strength workout and your trained muscles will light up here."
          action={<AppButton onPress={() => router.push("/logging")}>Log a workout</AppButton>}
        />
      ) : (
        <>
          {/* Body Map */}
          <BodyMap
            muscleData={weeklySetsMap}
            onSelectMuscle={(m) => setSelectedMuscle(m === selectedMuscle ? null : m)}
            selectedMuscle={selectedMuscle}
          />

          {/* One card: the tapped muscle, or the most trained one by default. */}
          {shown && (
            <MuscleDetail
              muscle={shown.muscle}
              lifetimeSets={shown.lifetimeSets}
              tierName={shown.tierName}
              tierIcon={shown.tierIcon}
              progressToNext={shown.progressToNext}
              hypertrophyScore={shown.hypertrophyScore}
            />
          )}

          <AppButton variant="secondary" onPress={() => router.push("/muscles")}>
            All muscle details
          </AppButton>
        </>
      )}
    </ScrollView>
  );
}
