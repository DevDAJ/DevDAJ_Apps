import { Text, View } from "react-native";
import Svg, { Line, Polygon, Polyline, Text as SvgText } from "react-native-svg";
import { colors } from "../../lib/theme";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";
import { changePhrase, spoken } from "../shared/chartSummary";

const HINT =
  "How many personal records (your best lift so far on an exercise) you set each week over the last 90 days.";

export default function PrTrendCard({
  data,
  color = colors.brand,
}: {
  data: { label: string; count: number }[];
  color?: string;
}) {
  const W = 300;
  const H = 160;
  const pad = 30;

  if (data.length < 2) {
    return (
      <Card>
        <HintedLabel title="PR Trend" hint={HINT} />
        <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 10 }}>
          Not enough data yet.
        </Text>
      </Card>
    );
  }

  const counts = data.map((d) => d.count);
  const max = Math.max(...counts);
  const cw = W - pad * 2;
  const ch = H - pad * 2;

  const pts = counts.map((v, i) => ({
    x: pad + (i / (counts.length - 1)) * cw,
    y: H - pad - (max > 0 ? (v / max) * ch : 0),
  }));

  const linePoints = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPoints = `${pts[0].x},${H - pad} ${linePoints} ${pts[pts.length - 1].x},${H - pad}`;

  const labelIndices = [0, Math.floor(counts.length / 2), counts.length - 1];
  const total = counts.reduce((a, b) => a + b, 0);
  const summary = `Personal records per week over the last ${counts.length} weeks, ${total} in total. Latest week ${counts[counts.length - 1]}, ${changePhrase(counts)}.`;

  return (
    <Card>
      <HintedLabel title="PR Trend" hint={HINT} style={{ marginBottom: 8 }} />
      <View accessible accessibilityLabel={summary}>
        <Svg width={W} height={H}>
          <Polygon points={areaPoints} fill={color} opacity={0.15} />
          <Polyline
            points={linePoints}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Line
            x1={pad}
            y1={H - pad}
            x2={W - pad}
            y2={H - pad}
            stroke={colors.borderStrong}
            strokeWidth={1}
          />
          {labelIndices.map((i) => (
            <SvgText
              key={i}
              x={pts[i].x}
              y={H - 8}
              fill={colors.textMuted}
              fontSize={12}
              textAnchor="middle"
            >
              {data[i].label}
            </SvgText>
          ))}
          <SvgText x={4} y={pad + 4} fill={colors.textMuted} fontSize={12}>
            {max}
          </SvgText>
        </Svg>
      </View>
    </Card>
  );
}
