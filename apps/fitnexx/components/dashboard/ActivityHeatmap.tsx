import { ScrollView, Text, View } from "react-native";
import { dayKey } from "../../lib/streak";
import { colors, colorScheme } from "../../lib/theme";
import type { DailySummary } from "../../lib/types";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";

const HINT =
  "Each square is one day from the last 6 months, and the brighter it is the more weight you lifted that day; consistency is the share of weeks you trained at least once.";

const CELL_SIZE = 13;
const CELL_GAP = 3;
const MONTHS_TO_SHOW = 6;

// Four steps of green per scheme; on light ground more activity reads darker.
const STEPS = {
  dark: ["#0e4429", "#006d32", "#26a641", "#39d353"],
  light: ["#9be9a8", "#40c463", "#30a14e", "#216e39"],
};

function getColor(intensity: number): string {
  if (intensity === 0)
    return colorScheme() === "dark" ? colors.surfaceRaised : colors.surfacePressed;
  const steps = STEPS[colorScheme()];
  if (intensity < 0.25) return steps[0];
  if (intensity < 0.5) return steps[1];
  if (intensity < 0.75) return steps[2];
  return steps[3];
}

export function ActivityHeatmap({ dailySummaries }: { dailySummaries: DailySummary[] }) {
  if (dailySummaries.length === 0) {
    return (
      <Card>
        <HintedLabel title="Activity" hint={HINT} />
        <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 10 }}>
          No activity yet. Start logging!
        </Text>
      </Card>
    );
  }

  const summaryMap = new Map(dailySummaries.map((s) => [s.date, s]));
  const maxVolume = Math.max(...dailySummaries.map((s) => s.totalVolume));

  const today = new Date();
  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - MONTHS_TO_SHOW * 30);

  const weeks: { date: Date; count: number; intensity: number }[][] = [];
  let currentWeek: { date: Date; count: number; intensity: number }[] = [];

  const d = new Date(startDate);
  while (d <= today) {
    const dateStr = dayKey(d);
    const summary = summaryMap.get(dateStr);
    const count = summary?.sets || 0;
    const intensity = maxVolume > 0 ? (summary?.totalVolume || 0) / maxVolume : 0;

    currentWeek.push({ date: new Date(d), count, intensity });

    if (d.getDay() === 6 || d.getTime() >= today.getTime()) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
    d.setDate(d.getDate() + 1);
  }
  if (currentWeek.length > 0) weeks.push(currentWeek);

  const totalDays = weeks.flat().filter((day) => day.count > 0).length;
  // Share of weeks on the grid with at least one session, so it can never pass 100%.
  const consistency = weeklyConsistency(weeks);

  return (
    <Card>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <HintedLabel title="Activity" hint={HINT} />
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{consistency}% consistency</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessible
        accessibilityLabel={`Activity over the last ${MONTHS_TO_SHOW} months: trained on ${totalDays} ${totalDays === 1 ? "day" : "days"}, ${consistency} percent consistency.`}
      >
        <View style={{ flexDirection: "row", gap: CELL_GAP }}>
          {weeks.map((week) => (
            <View key={week[0].date.toISOString()} style={{ gap: CELL_GAP }}>
              {week.map((day) => (
                <View
                  key={day.date.toISOString()}
                  style={{
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    borderRadius: 3,
                    backgroundColor: getColor(day.intensity),
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          marginTop: 10,
          alignSelf: "flex-end",
        }}
      >
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>Less</Text>
        {[0, 0.25, 0.5, 0.75, 1].map((i) => (
          <View
            key={i}
            style={{
              width: 11,
              height: 11,
              borderRadius: 2,
              backgroundColor: getColor(i),
            }}
          />
        ))}
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>More</Text>
      </View>
    </Card>
  );
}

export function weeklyConsistency(weeks: { count: number }[][]): number {
  if (weeks.length === 0) return 0;
  const active = weeks.filter((week) => week.some((day) => day.count > 0)).length;
  return Math.round((active / weeks.length) * 100);
}
