import { Text, View } from "react-native";
import { plural } from "../../lib/format";
import { colors } from "../../lib/theme";
import type { PlateauInfo } from "../../lib/types";
import { Badge } from "../shared/Badge";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";

const HINT =
  "Exercises where your estimated strength has not gone up for 3 or more sessions in a row.";

export function PlateauCard({ plateaus }: { plateaus: PlateauInfo[] }) {
  if (plateaus.length === 0) {
    return (
      <Card>
        <HintedLabel title="Plateaus" hint={HINT} />
        <Text style={{ color: colors.success, fontSize: 15, marginTop: 10 }}>
          No plateaus detected. Keep progressing!
        </Text>
      </Card>
    );
  }

  return (
    <Card>
      <HintedLabel title="Plateaus" hint={HINT} style={{ marginBottom: 12 }} />
      {plateaus.slice(0, 5).map((p, i) => (
        <View
          key={p.exerciseName}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingVertical: 10,
            borderTopWidth: i > 0 ? 1 : 0,
            borderTopColor: colors.border,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600" }}>
              {p.exerciseName}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
              Stuck for {plural(p.sessionsSinceProgress, "session")}
            </Text>
          </View>
          <Badge label={p.status === "static" ? "Static" : "Plateau"} variant="plateau" />
        </View>
      ))}
    </Card>
  );
}
