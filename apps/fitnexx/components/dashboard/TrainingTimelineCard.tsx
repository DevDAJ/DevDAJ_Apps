import { Text, View } from "react-native";
import { plural } from "../../lib/format";
import { colors } from "../../lib/theme";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";

const HINT =
  "Your level grows with the total working sets you have ever logged, and the time to the next level uses your pace over the last 30 days.";

export default function TrainingTimelineCard({
  tier,
  tierIndex,
  lifetimeSets,
  progressToNext,
  nextTier,
  weeksToNext,
}: {
  tier: string;
  tierIndex: number;
  lifetimeSets: number;
  progressToNext: number;
  nextTier: string | null;
  weeksToNext: number | null;
}) {
  const pct = Math.min(Math.max(progressToNext, 0), 100);

  return (
    <Card>
      <HintedLabel title="Training Journey" hint={HINT} style={{ marginBottom: 8 }} />

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.transparent,
            borderWidth: 1,
            borderColor: colors.borderStrong,
          }}
        >
          <Text style={{ color: colors.brand, fontSize: 14, fontWeight: "800" }}>
            {String(tierIndex + 1).padStart(2, "0")}
          </Text>
        </View>
        <View>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: "800" }}>{tier}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {lifetimeSets.toLocaleString()} lifetime {lifetimeSets === 1 ? "set" : "sets"}
          </Text>
        </View>
      </View>

      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: colors.surfacePressed,
          overflow: "hidden",
          marginTop: 14,
        }}
      >
        <View
          style={{
            height: 8,
            borderRadius: 4,
            width: `${pct}%`,
            backgroundColor: colors.brand,
          }}
        />
      </View>
      <Text
        style={{
          color: colors.textMuted,
          fontSize: 12,
          textAlign: "right",
          marginTop: 4,
        }}
      >
        {pct.toFixed(0)}%
      </Text>

      {nextTier && (
        <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 6 }}>
          Next: <Text style={{ color: colors.text, fontWeight: "700" }}>{nextTier}</Text>
          {weeksToNext != null && ` in ~${plural(weeksToNext, "week")}`}
        </Text>
      )}
    </Card>
  );
}
