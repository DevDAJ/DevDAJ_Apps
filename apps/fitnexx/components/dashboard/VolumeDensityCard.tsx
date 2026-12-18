import { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import Svg, { Line, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { colors, radii } from "../../lib/theme";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";
import { changePhrase, spoken } from "../shared/chartSummary";

const HINT =
  "Volume is the total weight you lifted each week (weight times reps), and sets per workout is the average number of sets in each workout that week.";

export default function VolumeDensityCard({
  data,
}: {
  data: { label: string; volume: number; density: number }[];
}) {
  const [mode, setMode] = useState<"volume" | "density">("volume");
  const W = 300;
  const H = 160;
  const pad = 30;

  if (data.length < 2) {
    return (
      <Card>
        <HintedLabel title="Volume & Sets" hint={HINT} />
        <Text style={{ color: colors.textMuted, fontSize: 14, marginTop: 10 }}>
          Not enough data yet.
        </Text>
      </Card>
    );
  }

  const isVol = mode === "volume";
  const values = data.map((d) => (isVol ? d.volume : d.density));
  const max = Math.max(...values);
  const cw = W - pad * 2;
  const ch = H - pad * 2;

  const labelIndices = [0, Math.floor(data.length / 2), data.length - 1];
  const summary = `${isVol ? "Volume" : "Sets per workout"} over the last ${data.length} weeks, latest week ${spoken(values[values.length - 1])}, ${changePhrase(values)}.`;

  return (
    <Card>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <HintedLabel title="Volume & Sets" hint={HINT} />
        <View style={{ flexDirection: "row", gap: 4 }}>
          {(["volume", "density"] as const).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setMode(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === m }}
              hitSlop={12}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: radii.full,
                backgroundColor: mode === m ? colors.brand : colors.transparent,
                borderWidth: 1,
                borderColor: mode === m ? colors.brand : colors.border,
              }}
            >
              <Text
                style={{
                  color: mode === m ? colors.onBrand : colors.textSecondary,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {m === "volume" ? "Volume" : "Sets per workout"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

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
          {isVol
            ? (() => {
                const pts = values.map((v, i) => ({
                  x: pad + (i / (values.length - 1)) * cw,
                  y: H - pad - (max > 0 ? (v / max) * ch : 0),
                }));
                const linePoints = pts.map((p) => `${p.x},${p.y}`).join(" ");
                return (
                  <>
                    <Polygon
                      points={`${pts[0].x},${H - pad} ${linePoints} ${pts[pts.length - 1].x},${H - pad}`}
                      fill={colors.brand}
                      opacity={0.15}
                    />
                    <Polyline
                      points={linePoints}
                      fill="none"
                      stroke={colors.brand}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                );
              })()
            : values.map((v, i) => {
                const barW = Math.min(cw / data.length - 4, 30);
                const barH = max > 0 ? (v / max) * ch : 0;
                const x = pad + (i / data.length) * cw + 2;
                return (
                  <Rect
                    key={data[i].label}
                    x={x}
                    y={H - pad - barH}
                    width={barW}
                    height={barH}
                    fill={colors.success}
                    rx={3}
                  />
                );
              })}
          {labelIndices.map((i) => (
            <SvgText
              key={i}
              x={pad + (i / (values.length - 1)) * cw}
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
