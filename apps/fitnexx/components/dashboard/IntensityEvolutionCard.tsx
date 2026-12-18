import { Text, View } from "react-native";
import Svg, { Line, Polygon, Text as SvgText } from "react-native-svg";
import { colors } from "../../lib/theme";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";
import { spoken } from "../shared/chartSummary";

const HINT =
  "How many working sets each week used 1 to 5 reps (strength), 6 to 12 reps (muscle growth) or 13 or more reps (endurance).";

const zones = () =>
  [
    { key: "endurance", label: "Endurance (13+ reps)", color: colors.success },
    { key: "hypertrophy", label: "Muscle growth (6-12 reps)", color: colors.brand },
    { key: "strength", label: "Strength (1-5 reps)", color: colors.danger },
  ] as const;

export default function IntensityEvolutionCard({
  data,
}: {
  data: {
    label: string;
    strength: number;
    hypertrophy: number;
    endurance: number;
  }[];
}) {
  const W = 300;
  const H = 160;
  const pad = 30;

  if (data.length < 2) {
    return (
      <Card>
        <HintedLabel title="Intensity Zones" hint={HINT} />
        <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 10 }}>
          Not enough data yet.
        </Text>
      </Card>
    );
  }

  const totals = data.map((d) => d.endurance + d.hypertrophy + d.strength);
  const maxTotal = Math.max(...totals);
  const cw = W - pad * 2;
  const ch = H - pad * 2;
  const labelIndices = [0, Math.floor(data.length / 2), data.length - 1];
  const last = data[data.length - 1];
  const summary = `Working sets by rep range over the last ${data.length} weeks. Latest week, ${last.label}: ${spoken(last.strength)} strength, ${spoken(last.hypertrophy)} muscle growth and ${spoken(last.endurance)} endurance sets.`;

  return (
    <Card>
      <HintedLabel title="Intensity Zones" hint={HINT} style={{ marginBottom: 8 }} />
      <View accessible accessibilityLabel={summary}>
        <Svg width={W} height={H}>
          <Line
            x1={pad}
            y1={H - pad}
            x2={W - pad}
            y2={H - pad}
            stroke={colors.borderStrong}
            strokeWidth={1}
          />
          {zones().map((zone) => {
            const topPts: string[] = [];
            const botPts: string[] = [];
            for (let i = 0; i < data.length; i++) {
              const x = pad + (i / (data.length - 1)) * cw;
              const d = data[i];
              let base = 0;
              if (zone.key === "endurance") base = 0;
              else if (zone.key === "hypertrophy") base = d.endurance;
              else base = d.endurance + d.hypertrophy;
              const val = d[zone.key];
              const bot = H - pad - (maxTotal > 0 ? (base / maxTotal) * ch : 0);
              const top = H - pad - (maxTotal > 0 ? ((base + val) / maxTotal) * ch : 0);
              topPts.push(`${x},${top}`);
              botPts.unshift(`${x},${bot}`);
            }
            return (
              <Polygon
                key={zone.key}
                points={`${topPts.join(" ")} ${botPts.join(" ")}`}
                fill={zone.color}
                opacity={0.7}
              />
            );
          })}
          {labelIndices.map((i) => (
            <SvgText
              key={i}
              x={pad + (i / (data.length - 1)) * cw}
              y={H - 8}
              fill={colors.textMuted}
              fontSize={12}
              textAnchor="middle"
            >
              {data[i].label}
            </SvgText>
          ))}
        </Svg>
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 12,
          marginTop: 8,
        }}
      >
        {zones().map((z) => (
          <View key={z.key} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: z.color,
              }}
            />
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{z.label}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
