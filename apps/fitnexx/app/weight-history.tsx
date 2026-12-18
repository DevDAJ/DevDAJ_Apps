import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { changePhrase } from "../components/shared/chartSummary";
import { LineChart } from "../components/shared/Sparkline";
import { Card, EmptyState, ScreenTitle } from "../components/shared/ui";
import { fmtWeight } from "../lib/bodyMetrics";
import { useAppStore } from "../lib/store";
import { colors, spacing } from "../lib/theme";
import { showDialog } from "../components/shared/Dialog";

export default function WeightHistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const bodyMetrics = useAppStore((s) => s.bodyMetrics);
  const deleteBodyMetrics = useAppStore((s) => s.deleteBodyMetrics);
  const isLbs = useAppStore((s) => s.weightUnit) === "lbs";

  const weightSeries = useMemo(
    () =>
      [...bodyMetrics]
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .map((m) => m.weight),
    [bodyMetrics],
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
        <ScreenTitle>Weight history</ScreenTitle>
      </View>

      {bodyMetrics.length === 0 ? (
        <EmptyState
          title="No weight entries yet"
          description="Add one from the profile card in Settings."
        />
      ) : (
        <Card>
          {weightSeries.length >= 2 && (
            <View
              accessible
              accessibilityLabel={`Weight over ${weightSeries.length} entries, latest ${fmtWeight(weightSeries[weightSeries.length - 1], isLbs)}, ${changePhrase(weightSeries)} since the entry before.`}
              style={{ alignItems: "center", marginVertical: 8 }}
            >
              <LineChart data={weightSeries} color={colors.success} width={300} height={80} />
            </View>
          )}
          {bodyMetrics.map((m, i) => {
            const weightLabel = fmtWeight(m.weight, isLbs);
            const dateLabel = new Date(m.date).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            return (
              <View
                key={`${m.date}-${i}`}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingVertical: 6,
                  borderTopWidth: i > 0 ? 1 : 0,
                  borderTopColor: colors.border,
                }}
              >
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
                  {weightLabel}
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>{dateLabel}</Text>
                  <TouchableOpacity
                    hitSlop={14}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete weight entry from ${dateLabel}`}
                    onPress={() =>
                      showDialog(
                        "Delete entry?",
                        `Remove ${weightLabel} from ${dateLabel}? This cannot be undone.`,
                        [
                          { text: "Cancel", style: "cancel" },
                          {
                            text: "Delete",
                            style: "destructive",
                            onPress: () => void deleteBodyMetrics(m.date),
                          },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: colors.textMuted, fontSize: 14 }}>✕</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </Card>
      )}
    </ScrollView>
  );
}
