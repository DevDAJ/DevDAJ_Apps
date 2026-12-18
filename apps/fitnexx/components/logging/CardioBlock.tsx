import { useEffect, useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import {
  cardioTotals,
  formatDuration,
  fromDisplaySpeed,
  parseDuration,
  speedUnitLabel,
  toDisplaySpeed,
} from "../../lib/cardio";
import { useAppStore } from "../../lib/store";
import { colors } from "../../lib/theme";
import type { ExerciseAsset, ExerciseEntry, WorkoutSet } from "../../lib/types";
import { Card } from "../shared/ui";
import { DecimalInput } from "./SetRow";

function clampRounds(value: number): number {
  return Math.max(1, Math.min(99, Math.floor(value)));
}

export function CardioBlock({
  entry,
  exerciseIndex,
  onUpdateExercise,
  onRemoveExercise,
  asset,
  onShowInfo,
}: {
  entry: ExerciseEntry;
  exerciseIndex: number;
  onUpdateExercise: (index: number, entry: ExerciseEntry) => void;
  onRemoveExercise: (index: number) => void;
  asset?: ExerciseAsset;
  onShowInfo?: (asset: ExerciseAsset) => void;
}) {
  const weightUnit = useAppStore((s) => s.weightUnit);
  const unit = speedUnitLabel(weightUnit);
  const totals = cardioTotals(entry);
  const totalDistance = weightUnit === "lbs" ? totals.distanceKm / 1.609344 : totals.distanceKm;
  const distanceUnit = weightUnit === "lbs" ? "mi" : "km";

  const updateSet = (setIndex: number, updates: Partial<WorkoutSet>) => {
    const newSets = [...entry.sets];
    newSets[setIndex] = { ...newSets[setIndex], ...updates };
    onUpdateExercise(exerciseIndex, { ...entry, sets: newSets });
  };

  const removeSet = (setIndex: number) => {
    const newSets = entry.sets.filter((_, i) => i !== setIndex);
    const next: ExerciseEntry = { ...entry, sets: newSets };
    if (newSets.length < 2) delete next.rounds;
    onUpdateExercise(exerciseIndex, next);
  };

  const addSegment = () => {
    const last = entry.sets[entry.sets.length - 1];
    const next: WorkoutSet = {
      weight: 0,
      reps: 0,
      setType: "normal",
      durationSec: last?.durationSec ?? 0,
      speed: last?.speed ?? 0,
    };
    if (last?.incline !== undefined) next.incline = last.incline;
    onUpdateExercise(exerciseIndex, { ...entry, sets: [...entry.sets, next] });
  };

  const setRounds = (rounds: number) => {
    const nextRounds = clampRounds(rounds);
    onUpdateExercise(exerciseIndex, { ...entry, rounds: nextRounds });
  };

  return (
    <Card style={{ padding: 14 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        {asset && (asset.imageUrl || asset.gifUrl) && onShowInfo ? (
          <TouchableOpacity onPress={() => onShowInfo(asset)} activeOpacity={0.8}>
            <Text style={{ color: colors.brand, fontSize: 13, fontWeight: "600" }}>Info</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 4 }} />
        )}
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: "700", flex: 1 }}>
          {entry.exerciseName}
        </Text>
        <TouchableOpacity onPress={() => onRemoveExercise(exerciseIndex)}>
          <Text style={{ color: colors.danger, fontSize: 13 }}>Remove</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginBottom: 6, paddingLeft: 28 }}>
        <Text style={{ color: colors.textMuted, fontSize: 11, width: 72, textAlign: "center" }}>
          TIME
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 11, width: 72, textAlign: "center" }}>
          {unit.toUpperCase()}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 11, width: 58, textAlign: "center" }}>
          INCL.
        </Text>
      </View>

      {entry.sets.map((set, i) => (
        <SegmentRow
          // biome-ignore lint/suspicious/noArrayIndexKey: segment order is its identity.
          key={i}
          index={i}
          set={set}
          unit={unit}
          weightUnit={weightUnit}
          showRemove={entry.sets.length > 1}
          onUpdate={(updates) => updateSet(i, updates)}
          onRemove={() => removeSet(i)}
        />
      ))}

      <TouchableOpacity
        onPress={addSegment}
        style={{
          marginTop: 8,
          paddingVertical: 10,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          borderStyle: "dashed",
          alignItems: "center",
        }}
      >
        <Text style={{ color: colors.brand, fontSize: 14, fontWeight: "600" }}>+ Add interval</Text>
      </TouchableOpacity>

      {entry.sets.length >= 2 && (
        <View
          style={{
            marginTop: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>Repeat</Text>
          <TouchableOpacity
            onPress={() => setRounds((entry.rounds ?? 1) - 1)}
            style={roundButtonStyle}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>-</Text>
          </TouchableOpacity>
          <Text
            style={{
              color: colors.text,
              fontSize: 15,
              fontWeight: "700",
              minWidth: 24,
              textAlign: "center",
            }}
          >
            {entry.rounds ?? 1}
          </Text>
          <TouchableOpacity
            onPress={() => setRounds((entry.rounds ?? 1) + 1)}
            style={roundButtonStyle}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>+</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>x</Text>
        </View>
      )}

      <View
        style={{
          marginTop: 12,
          paddingTop: 10,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          flexDirection: "row",
          gap: 14,
        }}
      >
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
          Total {formatDuration(totals.durationSec)}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
          {totalDistance.toFixed(2)} {distanceUnit}
        </Text>
      </View>
    </Card>
  );
}

function SegmentRow({
  index,
  set,
  unit,
  weightUnit,
  showRemove,
  onUpdate,
  onRemove,
}: {
  index: number;
  set: WorkoutSet;
  unit: "km/h" | "mph";
  weightUnit: "kg" | "lbs";
  showRemove: boolean;
  onUpdate: (updates: Partial<WorkoutSet>) => void;
  onRemove: () => void;
}) {
  const [timeText, setTimeText] = useState(set.durationSec ? formatDuration(set.durationSec) : "");

  useEffect(() => {
    const parsed = parseDuration(timeText);
    const current = parsed ?? undefined;
    const prop = set.durationSec && set.durationSec > 0 ? set.durationSec : undefined;
    if (current !== prop) {
      setTimeText(prop ? formatDuration(prop) : "");
    }
  }, [set.durationSec]);

  const commitTime = () => {
    const parsed = parseDuration(timeText);
    onUpdate({ durationSec: parsed ?? 0 });
    setTimeText(parsed ? formatDuration(parsed) : "");
  };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}>
      <Text style={{ color: colors.textMuted, fontSize: 13, width: 20, textAlign: "center" }}>
        {index + 1}
      </Text>
      <TextInput
        placeholder="mm:ss"
        placeholderTextColor={colors.textMuted}
        keyboardType="numbers-and-punctuation"
        value={timeText}
        onChangeText={setTimeText}
        onBlur={commitTime}
        onSubmitEditing={commitTime}
        style={{
          backgroundColor: colors.surfaceRaised,
          borderRadius: 8,
          padding: 8,
          color: colors.text,
          fontSize: 14,
          textAlign: "center",
          borderWidth: 1,
          borderColor: colors.border,
          width: 72,
        }}
      />
      <View style={{ width: 72 }}>
        <DecimalInput
          placeholder="0"
          keyboardType="decimal-pad"
          selectTextOnFocus
          value={set.speed !== undefined ? toDisplaySpeed(set.speed, weightUnit) : undefined}
          allowUndefined
          onValueChange={(v) =>
            onUpdate({ speed: v === undefined ? 0 : fromDisplaySpeed(v, weightUnit) })
          }
          style={{
            backgroundColor: colors.surfaceRaised,
            borderRadius: 8,
            padding: 8,
            color: colors.text,
            fontSize: 14,
            textAlign: "center",
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
      </View>
      <View style={{ width: 58 }}>
        <DecimalInput
          placeholder="Incl."
          keyboardType="decimal-pad"
          selectTextOnFocus
          value={set.incline}
          allowUndefined
          onValueChange={(v) => onUpdate({ incline: v ?? undefined })}
          style={{
            backgroundColor: colors.surfaceRaised,
            borderRadius: 8,
            padding: 8,
            color: colors.text,
            fontSize: 14,
            textAlign: "center",
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 11, width: 28 }}>
        {unit === "mph" ? "mph" : ""}
      </Text>
      {showRemove ? (
        <TouchableOpacity onPress={onRemove}>
          <Text style={{ color: colors.danger, fontSize: 18, paddingHorizontal: 4 }}>×</Text>
        </TouchableOpacity>
      ) : (
        <View style={{ width: 18 }} />
      )}
    </View>
  );
}

const roundButtonStyle = {
  width: 28,
  height: 28,
  borderRadius: 8,
  borderWidth: 1,
  borderColor: colors.borderStrong,
  alignItems: "center" as const,
  justifyContent: "center" as const,
  backgroundColor: colors.surfaceRaised,
};
