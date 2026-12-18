import { Image, Text, TouchableOpacity, View } from "react-native";
import {
  cardioTotals,
  formatDuration,
  isCardio,
  speedUnitLabel,
  toDisplaySpeed,
} from "../../lib/cardio";
import { useAppStore } from "../../lib/store";
import { plural } from "../../lib/format";
import { colors, radii } from "../../lib/theme";
import type { ExerciseEntry, WeightUnit, Workout, WorkoutSet } from "../../lib/types";
import { SET_TYPE_COLORS, SET_TYPE_LABELS } from "../../lib/types";
import { useExerciseEquipment } from "../../lib/useExerciseEquipment";
import { Badge } from "../shared/Badge";

export function SessionCard({
  workout,
  prevWorkout,
  isExpanded,
  onToggle,
  onExercisePress,
  onEdit,
  onDelete,
}: {
  workout: Workout;
  prevWorkout: Workout | null;
  isExpanded: boolean;
  onToggle: () => void;
  onExercisePress: (name: string) => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const weightUnit = useAppStore((s) => s.weightUnit);
  const date = new Date(workout.date);
  const dayName = date.toLocaleDateString("en-US", { weekday: "short" });
  const dateStr = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const durationMin = Math.floor(workout.duration / 60);
  const prCount = workout.exercises.reduce((a, e) => a + e.sets.filter((s) => s.isPr).length, 0);
  const delta = prevWorkout ? { volume: workout.totalVolume - prevWorkout.totalVolume } : null;
  const images: Record<string, string> = {};
  const { byName } = useExerciseEquipment();
  for (const ex of workout.exercises) {
    const asset = byName[ex.exerciseName.toLowerCase()];
    const url = asset?.gifUrl ?? asset?.imageUrl;
    if (url) images[ex.exerciseName.toLowerCase()] = url;
  }

  return (
    <View
      style={{
        backgroundColor: colors.transparent,
        borderRadius: radii.xl,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 8,
      }}
    >
      <TouchableOpacity onPress={onToggle} activeOpacity={0.8} style={{ padding: 16 }}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>
              {workout.title}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 2 }}>
              {dayName}, {dateStr}
            </Text>
          </View>
          {prCount > 0 && <Badge label={plural(prCount, "PR")} variant="pr" />}
        </View>

        <View
          style={{
            flexDirection: "row",
            gap: 14,
            marginTop: 10,
            alignItems: "center",
          }}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {plural(workout.exercises.length, "exercise")}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
            {formatVol(workout.totalVolume)} volume
          </Text>
          {durationMin > 0 && (
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{durationMin} min</Text>
          )}
          {delta && delta.volume !== 0 && (
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 4,
              }}
            >
              <Text
                style={{
                  color:
                    delta.volume > 0
                      ? colors.success
                      : delta.volume < 0
                        ? colors.danger
                        : colors.textMuted,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {delta.volume > 0 ? "+" : delta.volume < 0 ? "−" : ""}
                {formatVol(Math.abs(delta.volume))} vs previous
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>

      {isExpanded && (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingVertical: 12,
            paddingHorizontal: 16,
          }}
        >
          {workout.exercises.map((ex, ei) => (
            <View key={`${ex.exerciseName}-${ei}`}>
              {ei > 0 && (
                <View
                  style={{
                    height: 1,
                    backgroundColor: colors.border,
                    marginVertical: 8,
                  }}
                />
              )}
              <TouchableOpacity
                onPress={() => onExercisePress(ex.exerciseName)}
                activeOpacity={0.6}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 2,
                }}
              >
                {images[ex.exerciseName.toLowerCase()] && (
                  <Image
                    source={{ uri: images[ex.exerciseName.toLowerCase()] }}
                    style={{ width: 36, height: 36, borderRadius: 6 }}
                  />
                )}
                <Text
                  style={{
                    color: colors.brand,
                    fontSize: 14,
                    fontWeight: "600",
                  }}
                >
                  {ex.exerciseName}
                </Text>
              </TouchableOpacity>
              {isCardio(ex) ? (
                <CardioSummary entry={ex} unit={weightUnit} />
              ) : (
                ex.sets.map((set, si) => (
                  <SetRow key={`${ex.exerciseName}-${si}`} set={set} index={si} unit={weightUnit} />
                ))
              )}
            </View>
          ))}
          {(onEdit || onDelete) && (
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
              {onEdit && <ActionButton label="Edit" color={colors.brand} onPress={onEdit} />}
              {onDelete && <ActionButton label="Delete" color={colors.danger} onPress={onDelete} />}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function ActionButton({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} workout`}
      style={{
        flex: 1,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.md,
      }}
    >
      <Text style={{ color, fontSize: 14, fontWeight: "700" }}>{label}</Text>
    </TouchableOpacity>
  );
}

function SetRow({ set, index, unit }: { set: WorkoutSet; index: number; unit: WeightUnit }) {
  const typeColor = SET_TYPE_COLORS[set.setType] || colors.textMuted;
  const typeLabel = SET_TYPE_LABELS[set.setType] || set.setType;

  return (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
        paddingVertical: 3,
        paddingLeft: 8,
        alignItems: "center",
      }}
    >
      <Text style={{ color: colors.textMuted, fontSize: 12, width: 18 }}>{index + 1}.</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {set.weight > 0 ? `${set.weight} ${unit}` : "BW"} x {set.reps}
      </Text>
      {set.rpe != null && (
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>RPE {set.rpe}</Text>
      )}
      {typeLabel && set.setType !== "normal" && (
        <View
          style={{
            backgroundColor: `${typeColor}20`,
            paddingHorizontal: 5,
            paddingVertical: 1,
            borderRadius: 3,
          }}
        >
          <Text style={{ color: typeColor, fontSize: 12, fontWeight: "600" }}>{typeLabel}</Text>
        </View>
      )}
      {set.isPr && (
        <Text style={{ color: colors.warning, fontSize: 12, fontWeight: "700" }}>PR</Text>
      )}
    </View>
  );
}

function CardioSummary({ entry, unit }: { entry: ExerciseEntry; unit: WeightUnit }) {
  const totals = cardioTotals(entry);
  const distance = unit === "lbs" ? totals.distanceKm / 1.609344 : totals.distanceKm;
  const distanceUnit = unit === "lbs" ? "mi" : "km";
  const speedLabel = speedUnitLabel(unit);
  const rounds = entry.rounds ?? 1;
  const segments = entry.sets
    .map((set) => {
      const duration = formatDuration(set.durationSec ?? 0);
      const speed = set.speed !== undefined ? toDisplaySpeed(set.speed, unit) : undefined;
      const incline = set.incline !== undefined ? ` incl. ${set.incline}` : "";
      if (speed !== undefined && speed > 0) {
        return `${duration} @ ${formatSpeed(speed)} ${speedLabel}${incline}`;
      }
      return `${duration}${incline}`;
    })
    .join(", ");
  const prefix = rounds > 1 ? `${rounds} x (${segments})` : segments;

  return (
    <View style={{ paddingVertical: 4, paddingLeft: 8 }}>
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {prefix} | {formatDuration(totals.durationSec)} | {distance.toFixed(2)} {distanceUnit}
      </Text>
    </View>
  );
}

function formatSpeed(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatVol(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return `${v}`;
}
