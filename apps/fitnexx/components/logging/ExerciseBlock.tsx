import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { Image, Pressable, Text, TouchableOpacity, View } from "react-native";
import { formatLastPerformance, lastPerformance } from "../../lib/lastPerformance";
import { useAppStore } from "../../lib/store";
import { colors, radii } from "../../lib/theme";
import type { ExerciseAsset, ExerciseEntry, WorkoutSet } from "../../lib/types";
import { Card } from "../shared/ui";
import { SetRow } from "./SetRow";
import { showDialog } from "../shared/Dialog";

export function ExerciseBlock({
  entry,
  exerciseIndex,
  onUpdateExercise,
  onRemoveExercise,
  asset,
  onShowInfo,
  doneSets,
  onToggleSetDone,
  onSetRemoved,
}: {
  entry: ExerciseEntry;
  exerciseIndex: number;
  onUpdateExercise: (index: number, entry: ExerciseEntry) => void;
  onRemoveExercise: (index: number) => void;
  asset?: ExerciseAsset;
  onShowInfo?: (asset: ExerciseAsset) => void;
  doneSets: boolean[];
  onToggleSetDone: (setIndex: number) => void;
  onSetRemoved: (setIndex: number) => void;
}) {
  const workouts = useAppStore((s) => s.workouts);
  const weightUnit = useAppStore((s) => s.weightUnit);
  const last = useMemo(
    () => lastPerformance(workouts, entry.exerciseName),
    [workouts, entry.exerciseName],
  );
  const lastFor = (i: number) => (last ? (last[i] ?? last[last.length - 1]) : undefined);

  // Fill only empty values from last session, adding sets it had that this one lacks.
  const copyLast = () => {
    if (!last) return;
    const count = Math.max(entry.sets.length, last.length);
    const sets = Array.from({ length: count }, (_, i): WorkoutSet => {
      const cur = entry.sets[i] ?? { weight: 0, reps: 0, setType: "normal" };
      const prev = lastFor(i);
      return {
        ...cur,
        weight: cur.weight || prev?.weight || 0,
        reps: cur.reps || prev?.reps || 0,
      };
    });
    onUpdateExercise(exerciseIndex, { ...entry, sets });
  };

  const updateSet = (setIndex: number, updates: Partial<WorkoutSet>) => {
    const newSets = [...entry.sets];
    newSets[setIndex] = { ...newSets[setIndex], ...updates };
    onUpdateExercise(exerciseIndex, { ...entry, sets: newSets });
  };

  const removeSet = (setIndex: number) => {
    const newSets = entry.sets.filter((_, i) => i !== setIndex);
    onUpdateExercise(exerciseIndex, { ...entry, sets: newSets });
    onSetRemoved(setIndex);
  };

  const addSet = () => {
    const lastSet = entry.sets[entry.sets.length - 1];
    const newSet: WorkoutSet = {
      weight: lastSet?.weight || 0,
      reps: lastSet?.reps || 0,
      rpe: undefined,
      setType: "normal",
    };
    onUpdateExercise(exerciseIndex, {
      ...entry,
      sets: [...entry.sets, newSet],
    });
  };

  const showInfo = asset && onShowInfo ? () => onShowInfo(asset) : undefined;
  const thumb = asset?.imageUrl ?? asset?.gifUrl;

  return (
    <Card>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          marginBottom: 8,
        }}
      >
        {thumb ? (
          <Pressable
            onPress={showInfo}
            accessibilityRole="button"
            accessibilityLabel={`How to do ${entry.exerciseName}`}
          >
            <Image
              source={{ uri: thumb }}
              style={{
                width: 44,
                height: 44,
                borderRadius: radii.md,
                backgroundColor: colors.surfaceRaised,
              }}
            />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>
            {entry.exerciseName}
          </Text>
          {last && (
            <Pressable
              onPress={copyLast}
              accessibilityRole="button"
              accessibilityLabel="Copy last session"
              hitSlop={{ top: 6, bottom: 6 }}
            >
              <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 2 }}>
                Last time: {formatLastPerformance(last, weightUnit)}
              </Text>
            </Pressable>
          )}
        </View>
        {showInfo ? (
          <TouchableOpacity
            onPress={showInfo}
            accessibilityRole="button"
            accessibilityLabel={`How to do ${entry.exerciseName}`}
            style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="information-circle-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={() =>
            showDialog(
              `Remove ${entry.exerciseName}?`,
              "Its sets in this workout will be removed.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Remove",
                  style: "destructive",
                  onPress: () => onRemoveExercise(exerciseIndex),
                },
              ],
            )
          }
          accessibilityRole="button"
          accessibilityLabel={`Remove ${entry.exerciseName}`}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      <View
        style={{
          flexDirection: "row",
          gap: 6,
          marginBottom: 6,
          paddingLeft: 30,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            width: 60,
            textAlign: "center",
          }}
        >
          KG
        </Text>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            width: 50,
            textAlign: "center",
          }}
        >
          REPS
        </Text>
        <View
          style={{
            width: 46,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
          }}
        >
          <Pressable
            onPress={() =>
              showDialog(
                "RPE",
                "RPE (rate of perceived exertion) is how hard a set felt from 1 to 10, where 10 means you could not do another rep.",
              )
            }
            accessibilityRole="button"
            accessibilityLabel="About RPE"
            hitSlop={12}
          >
            <Text
              style={{
                color: colors.textMuted,
                fontSize: 12,
                textDecorationLine: "underline",
                textDecorationStyle: "dotted",
              }}
            >
              RPE
            </Text>
          </Pressable>
        </View>
      </View>

      {entry.sets.map((set, i) => {
        const prev = lastFor(i);
        return (
          <SetRow
            // biome-ignore lint/suspicious/noArrayIndexKey: set order is its identity until sets gain persisted IDs.
            key={i}
            set={set}
            index={i}
            onUpdate={(u) => updateSet(i, u)}
            onRemove={() => removeSet(i)}
            showRemove={entry.sets.length > 1}
            placeholderWeight={prev && prev.weight > 0 ? String(prev.weight) : weightUnit}
            placeholderReps={prev && prev.reps > 0 ? String(prev.reps) : "reps"}
            done={!!doneSets[i]}
            onToggleDone={() => onToggleSetDone(i)}
          />
        );
      })}

      <TouchableOpacity
        onPress={addSet}
        accessibilityRole="button"
        style={{
          alignSelf: "flex-start",
          minHeight: 44,
          justifyContent: "center",
          paddingLeft: 30,
        }}
      >
        <Text style={{ color: colors.brand, fontSize: 14, fontWeight: "600" }}>+ Add set</Text>
      </TouchableOpacity>
    </Card>
  );
}
