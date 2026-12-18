import { useMemo } from "react";
import { Text, View } from "react-native";
import { useAppStore } from "../../lib/store";
import { computeNutritionRecap } from "../../lib/nutritionRecap";
import { colors } from "../../lib/theme";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";

const HINT =
  "Calories and protein are daily averages over the days you logged meals in the last 7 days, while water and sessions are totals for those 7 days.";

export function NutritionRecapCard() {
  const meals = useAppStore((s) => s.meals);
  const waterLog = useAppStore((s) => s.waterLog);
  const workouts = useAppStore((s) => s.workouts);

  const recap = useMemo(
    () => computeNutritionRecap(meals, waterLog, workouts),
    [meals, waterLog, workouts],
  );

  return (
    <Card>
      <HintedLabel title="Past 7 Days" hint={HINT} />
      <View style={{ flexDirection: "row", marginTop: 12, gap: 12 }}>
        <Stat label="kcal / day" value={`${recap.avgCals}`} color={colors.brand} />
        <Stat label="Protein / day" value={`${recap.avgProtein}g`} color={colors.success} />
        <Stat label="Water" value={`${(recap.waterMl / 1000).toFixed(1)}L`} color={colors.brand} />
        <Stat label="Sessions" value={`${recap.sessions}`} color={colors.warning} />
      </View>
    </Card>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color, fontSize: 18, fontWeight: "800" }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{label}</Text>
    </View>
  );
}
