import { View } from "react-native";
import Svg, { Line, Rect, Text as SvgText } from "react-native-svg";
import { colors } from "../../lib/theme";
import { Card } from "../shared/ui";
import { HintedLabel } from "../shared/InfoHint";

const HINT = "How many workouts you have logged on each day of the week across all your history.";

export default function WeeklyRhythmCard({
  data,
}: {
  data: { day: string; sessions: number; volume: number }[];
}) {
  const W = 300;
  const H = 160;
  const pad = 30;
  const days = data.slice(0, 7);
  const max = Math.max(...days.map((d) => d.sessions), 1);
  const cw = W - pad * 2;
  const ch = H - pad * 2;
  const barW = Math.min(cw / days.length - 4, 30);
  const busiest = days.reduce<(typeof days)[number] | undefined>(
    (best, d) => (!best || d.sessions > best.sessions ? d : best),
    undefined,
  );
  const summary = busiest?.sessions
    ? `Workouts by day of the week. Busiest day is ${busiest.day} with ${busiest.sessions} ${busiest.sessions === 1 ? "workout" : "workouts"}.`
    : "Workouts by day of the week. No workouts logged yet.";

  return (
    <Card>
      <HintedLabel title="Weekly Rhythm" hint={HINT} style={{ marginBottom: 8 }} />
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
          {days.map((d, i) => {
            const barH = (d.sessions / max) * ch;
            const x = pad + (i / days.length) * cw + 2;
            return (
              <Rect
                key={`bar-${d.day}`}
                x={x}
                y={H - pad - barH}
                width={barW}
                height={barH || 2}
                fill={d.sessions > 0 ? colors.brand : colors.surfacePressed}
                rx={3}
              />
            );
          })}
          {days.map((d, i) => (
            <SvgText
              key={`label-${d.day}`}
              x={pad + (i / days.length) * cw + barW / 2 + 2}
              y={H - 8}
              fill={colors.textMuted}
              fontSize={12}
              textAnchor="middle"
            >
              {d.day}
            </SvgText>
          ))}
        </Svg>
      </View>
    </Card>
  );
}
