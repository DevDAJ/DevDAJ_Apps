import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ExerciseSuggestions } from "../../components/ExerciseSuggestions";
import { CardioBlock } from "../../components/logging/CardioBlock";
import { ExerciseBlock } from "../../components/logging/ExerciseBlock";
import { ExercisePicker } from "../../components/logging/ExercisePicker";
import { REST_PRESETS, RestTimer, useRestTimer } from "../../components/logging/RestTimer";
import { SessionCard } from "../../components/logging/SessionCard";
import { SessionTimeFields } from "../../components/logging/SessionTimeFields";
import { OptionsSheet, SheetChip } from "../../components/logging/SetRow";
import { TemplatePicker } from "../../components/logging/TemplatePicker";
import { useDeleteWorkout } from "../../components/logging/useDeleteWorkout";
import { ScheduleSetup } from "../../components/ScheduleSetup";
import { showDialog } from "../../components/shared/Dialog";
import { ExerciseInfoSheet } from "../../components/shared/ExerciseInfoSheet";
import { SegmentedControl } from "../../components/shared/SegmentedControl";
import { useToast } from "../../components/shared/Toast";
import { AppButton, EmptyState, ScreenTitle } from "../../components/shared/ui";
import { TodaySchedule } from "../../components/TodaySchedule";
import { detectPrs, detectSessionVolumePr } from "../../lib/analysis/prDetection";
import { KEYS } from "../../lib/backupSchema";
import { withoutCardio } from "../../lib/cardio";
import { isExerciseAvailable } from "../../lib/gyms";
import { useAppStore } from "../../lib/store";
import { saveWorkoutAsTemplate } from "../../lib/templates";
import { plural } from "../../lib/format";
import { unfinishedSets, withoutEmptySets } from "../../lib/workoutDraft";
import { clearWorkoutNotification, showWorkoutNotification } from "../../lib/workoutNotification";
import { colors, fontSizes, spacing } from "../../lib/theme";
import type {
  ExerciseAsset,
  ExerciseEntry,
  Gym,
  Workout,
  WorkoutSet,
  WorkoutTemplate,
} from "../../lib/types";
import { useExerciseEquipment } from "../../lib/useExerciseEquipment";

export default function LoggingScreen() {
  const insets = useSafeAreaInsets();
  const workouts = useAppStore((s) => s.workouts);
  const addWorkout = useAppStore((s) => s.addWorkout);
  const deleteWithUndo = useDeleteWorkout();
  const currentGym = useAppStore((s) => s.currentGym);
  const schedule = useAppStore((s) => s.schedule);
  const templates = useAppStore((s) => s.templates);
  const weightUnit = useAppStore((s) => s.weightUnit);
  const toast = useToast();
  const router = useRouter();
  const { equipment, byName } = useExerciseEquipment();
  const [title, setTitle] = useState("");
  const [exercises, setExercises] = useState<ExerciseEntry[]>([]);
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [showTemplatePicker, setShowTemplatePicker] = useState(false);
  const [showScheduleSetup, setShowScheduleSetup] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [view, setView] = useState<"log" | "history">("log");
  const [infoItem, setInfoItem] = useState<ExerciseAsset | null>(null);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  // "Set done" ticks, parallel to exercises[i].sets[j]; kept in the draft, never in the session.
  const [done, setDone] = useState<boolean[][]>([]);
  // The past session being edited, or null while logging a new workout.
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [restored, setRestored] = useState(false);
  const restTimer = useRestTimer();

  // Restore the in-progress workout so closing or killing the app does not lose it.
  useEffect(() => {
    AsyncStorage.getItem(KEYS.ACTIVE_WORKOUT)
      .then((raw) => {
        if (!raw) return;
        const draft = JSON.parse(raw) as Partial<WorkoutDraft>;
        if (!Array.isArray(draft.exercises) || draft.exercises.length === 0) return;
        setTitle(draft.title ?? "");
        setExercises(draft.exercises);
        setDone(Array.isArray(draft.done) ? draft.done : []);
        setStartTime(draft.startTime ?? null);
        setEditingWorkout(draft.editingWorkout ?? null);
      })
      .catch(() => {})
      .finally(() => setRestored(true));
  }, []);

  useEffect(() => {
    if (!restored) return;
    if (exercises.length === 0) {
      void AsyncStorage.removeItem(KEYS.ACTIVE_WORKOUT);
      return;
    }
    const draft: WorkoutDraft = { title, exercises, done, startTime, editingWorkout };
    void AsyncStorage.setItem(KEYS.ACTIVE_WORKOUT, JSON.stringify(draft));
  }, [restored, title, exercises, done, startTime, editingWorkout]);

  // Ongoing notification while a new workout is running (not while editing a past one).
  const inProgress = exercises.length > 0 && !editingWorkout && startTime !== null;
  useEffect(() => {
    if (!restored) return;
    if (inProgress && startTime) void showWorkoutNotification(startTime, restTimer.endsAt);
    else void clearWorkoutNotification();
  }, [restored, inProgress, startTime, restTimer.endsAt]);

  // All Workouts opens a session for editing here with ?edit=<id>; runs once per value.
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  useEffect(() => {
    if (!edit || !restored) return;
    router.setParams({ edit: undefined });
    const target = workouts.find((w) => w.id === edit);
    if (target) editWorkout(target);
  }, [edit, restored]);

  const toggleSetDone = (ei: number, si: number) => {
    const next = !done[ei]?.[si];
    setDone((d) => {
      const copy = [...d];
      const row = [...(copy[ei] ?? [])];
      row[si] = next;
      copy[ei] = row;
      return copy;
    });
    if (next) restTimer.start();
  };

  const onSetRemoved = (ei: number, si: number) => {
    setDone((d) => {
      const copy = [...d];
      copy[ei] = (copy[ei] ?? []).filter((_, j) => j !== si);
      return copy;
    });
  };

  const resetWorkout = () => {
    setExercises([]);
    setTitle("");
    setDone([]);
    setStartTime(null);
    setEditingWorkout(null);
    restTimer.skip();
  };

  const addExercise = (asset: ExerciseAsset) => {
    const isCardioExercise = asset.category === "cardio";
    const newEntry: ExerciseEntry = isCardioExercise
      ? {
          exerciseName: asset.name,
          kind: "cardio",
          sets: [{ weight: 0, reps: 0, setType: "normal", durationSec: 0, speed: 0 }],
        }
      : {
          exerciseName: asset.name,
          sets: [{ weight: 0, reps: 0, setType: "normal" }],
        };
    setExercises((e) => [...e, newEntry]);
    setStartTime((t) => t ?? Date.now());
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const addExerciseFromTemplate = (ex: {
    exerciseName: string;
    targetSets: number;
    targetReps: number;
    kind?: "cardio";
  }) => {
    if (ex.kind === "cardio") {
      return {
        exerciseName: ex.exerciseName,
        kind: "cardio" as const,
        sets: [{ weight: 0, reps: 0, setType: "normal" as const, durationSec: 0, speed: 0 }],
      };
    }
    const sets: WorkoutSet[] = Array.from({ length: ex.targetSets }, () => ({
      weight: 0,
      reps: ex.targetReps,
      setType: "normal" as const,
    }));
    return { exerciseName: ex.exerciseName, sets };
  };

  const updateExercise = (index: number, entry: ExerciseEntry) => {
    setExercises((e) => {
      const copy = [...e];
      copy[index] = entry;
      return copy;
    });
  };

  const removeExercise = (index: number) => {
    setExercises((e) => e.filter((_, i) => i !== index));
    setDone((d) => d.filter((_, i) => i !== index));
  };

  const calculateTotalVolume = (): number => {
    return exercises.reduce((a, ex) => a + ex.sets.reduce((b, s) => b + s.weight * s.reps, 0), 0);
  };

  const finishWorkout = () => {
    if (exercises.length === 0) {
      showDialog("Empty Workout", "Add at least one exercise.");
      return;
    }
    const { empty, unticked } = unfinishedSets(exercises, done);
    if (empty === 0 && unticked === 0) {
      void saveWorkout();
      return;
    }
    const parts = [
      empty > 0 && `${plural(empty, "empty set")} will be left out`,
      unticked > 0 && `${plural(unticked, "set")} not ticked off`,
    ].filter(Boolean);
    showDialog(editingWorkout ? "Save changes?" : "Finish workout?", `${parts.join(", ")}.`, [
      { text: "Keep going", style: "cancel" },
      { text: editingWorkout ? "Save anyway" : "Finish anyway", onPress: () => void saveWorkout() },
    ]);
  };

  const saveWorkout = async () => {
    // Copies, so the PR loop below never mutates React state; old PR flags are recomputed.
    const savedExercises = withoutEmptySets(exercises).map((e) => ({
      ...e,
      sets: e.sets.map(({ isPr: _isPr, prTypes: _prTypes, ...s }) => s),
    }));
    if (savedExercises.length === 0) {
      showDialog("Nothing to save", "Log reps or time for at least one set.");
      return;
    }
    const workout: Workout = editingWorkout
      ? {
          ...editingWorkout,
          title: title || editingWorkout.title,
          exercises: savedExercises,
          totalVolume: calculateTotalVolume(),
        }
      : {
          id: `w_${Date.now()}`,
          date: new Date(startTime ?? Date.now()).toISOString(),
          title: title || `Workout ${new Date().toLocaleDateString()}`,
          exercises: savedExercises,
          duration: startTime ? Math.floor((Date.now() - startTime) / 1000) : 0,
          totalVolume: calculateTotalVolume(),
        };
    const others = workouts.filter((w) => w.id !== workout.id);

    const prResults = detectPrs(withoutCardio([...others, workout]));
    const recentPrs = prResults.filter((pr) => pr.date === workout.date);
    for (const pr of recentPrs) {
      const ex = workout.exercises.find((e) => e.exerciseName === pr.exerciseName);
      if (ex) {
        for (const set of ex.sets) {
          if (!set.isPr) {
            set.isPr = true;
            set.prTypes = [pr.prType];
            break;
          }
        }
      }
    }

    await addWorkout(workout);

    const prCount = recentPrs.length;
    const sessionPr = detectSessionVolumePr(others, workout);
    if (prCount > 0) {
      toast.showToast(`${plural(prCount, "new PR")} detected!`, "pr");
    } else if (sessionPr) {
      toast.showToast("New session volume PR!", "pr");
    } else {
      toast.showToast(editingWorkout ? "Workout updated!" : "Workout saved!", "success");
    }

    resetWorkout();
  };

  const handleTemplateSelect = (template: WorkoutTemplate) => {
    const newExercises = template.exercises.map(addExerciseFromTemplate);
    setExercises(newExercises);
    setTitle(template.name);
    setDone([]);
    setStartTime((t) => t ?? Date.now());
  };

  const editWorkout = (w: Workout) => {
    if (exercises.length > 0) {
      showDialog(
        "Workout in progress",
        "Finish or discard the current workout before editing a past one.",
      );
      return;
    }
    setEditingWorkout(w);
    setTitle(w.title);
    setExercises(w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s })) })));
    setDone([]);
    setStartTime(null);
    setView("log");
  };

  const deleteSession = (w: Workout) => {
    if (editingWorkout?.id === w.id) resetWorkout();
    deleteWithUndo(w);
  };

  const saveAsTemplate = async () => {
    if (exercises.length === 0) {
      showDialog("Empty Workout", "Add exercises first.");
      return;
    }
    const workout: Workout = {
      id: `tmp_${Date.now()}`,
      date: new Date().toISOString(),
      title: title || "Template",
      exercises,
      duration: 0,
      totalVolume: 0,
    };
    await saveWorkoutAsTemplate(workout, title || "Untitled Template");
    showDialog("Saved", "Template saved!");
  };

  // Mirrors TodaySchedule: when it shows its Start Workout button, that is the main action.
  const todayEntry = schedule?.days.find((d) => d.dayOfWeek === new Date().getDay());
  const hasScheduledStart = !!todayEntry && templates.some((t) => t.id === todayEntry.templateId);
  const active = view === "log" && exercises.length > 0;
  const setCount = exercises.reduce((a, ex) => a + ex.sets.length, 0);

  const confirmDiscard = () =>
    showDialog(
      editingWorkout ? "Discard changes?" : "Discard workout?",
      editingWorkout
        ? "Your edits to this session will be lost."
        : "Everything logged in this workout will be removed.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Discard", style: "destructive", onPress: resetWorkout },
      ],
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: active ? spacing.xl : 100,
          gap: 12,
        }}
      >
        <ScreenTitle>Workouts</ScreenTitle>

        <SegmentedControl
          options={[
            { label: "Log", value: "log" },
            { label: "History", value: "history" },
          ]}
          value={view}
          onChange={setView}
        />

        {view === "history" ? (
          workouts.length === 0 ? (
            <EmptyState
              title="No workouts logged yet"
              description="Switch to Log and start training."
            />
          ) : (
            <View style={{ marginTop: 4 }}>
              {workouts.map((workout, wi) => {
                const isExpanded = expandedId === workout.id;
                // Compare like with like: the last earlier session with the same title (Push vs Push).
                const prevWorkout =
                  workouts.slice(wi + 1).find((w) => w.title === workout.title) ?? null;
                return (
                  <SessionCard
                    key={workout.id}
                    workout={workout}
                    prevWorkout={prevWorkout}
                    isExpanded={isExpanded}
                    onToggle={() => setExpandedId(isExpanded ? null : workout.id)}
                    onExercisePress={(name) => router.push(`/exercise/${encodeURIComponent(name)}`)}
                    onEdit={() => editWorkout(workout)}
                    onDelete={() => deleteSession(workout)}
                  />
                );
              })}
            </View>
          )
        ) : (
          <>
            {currentGym && (
              <View
                style={{
                  backgroundColor: colors.transparent,
                  borderRadius: 10,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: colors.success,
                }}
              >
                <Text
                  style={{
                    color: colors.success,
                    fontSize: 13,
                    fontWeight: "700",
                  }}
                >
                  ✓ At {currentGym.name}
                </Text>
              </View>
            )}

            <ExerciseSuggestions collapsed />

            <TodaySchedule
              onStartTemplate={handleTemplateSelect}
              startVariant={exercises.length === 0 ? "primary" : "secondary"}
            />

            {exercises.length === 0 ? (
              <View
                style={{
                  alignItems: "center",
                  paddingVertical: 40,
                  paddingHorizontal: 24,
                }}
              >
                <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>
                  Ready to train?
                </Text>
                <Text
                  style={{
                    color: colors.textSecondary,
                    fontSize: 14,
                    marginTop: 6,
                    textAlign: "center",
                  }}
                >
                  Add an exercise or load a template to get your sets in.
                </Text>
                <View style={{ alignSelf: "stretch", gap: spacing.sm, marginTop: 20 }}>
                  <AppButton
                    variant={hasScheduledStart ? "secondary" : "primary"}
                    onPress={() => setShowExercisePicker(true)}
                  >
                    Start workout
                  </AppButton>
                  <AppButton onPress={() => setShowTemplatePicker(true)} variant="ghost">
                    <Text style={brandText()}>Start from a template</Text>
                  </AppButton>
                  <AppButton
                    onPress={() => setShowScheduleSetup(true)}
                    variant="ghost"
                    style={{ alignSelf: "center" }}
                  >
                    <Text style={[brandText(), { fontWeight: "600" }]}>Edit schedule</Text>
                  </AppButton>
                </View>
              </View>
            ) : (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder="Untitled workout"
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel="Workout title"
                    style={{
                      flex: 1,
                      minHeight: 44,
                      color: colors.text,
                      fontSize: 20,
                      fontWeight: "700",
                      padding: 0,
                    }}
                  />
                  {inProgress && startTime && <ElapsedTime since={startTime} />}
                  <TouchableOpacity
                    onPress={() => setShowOptions(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Workout options"
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="ellipsis-horizontal" size={24} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {editingWorkout && (
                  <SessionTimeFields
                    key={editingWorkout.id}
                    workout={editingWorkout}
                    onChange={(updates) => setEditingWorkout((w) => (w ? { ...w, ...updates } : w))}
                  />
                )}

                {exercises.map((entry, i) => {
                  if (entry.kind === "cardio") {
                    return (
                      <CardioBlock
                        key={`${entry.exerciseName}-${i}`}
                        entry={entry}
                        exerciseIndex={i}
                        onUpdateExercise={updateExercise}
                        onRemoveExercise={removeExercise}
                        asset={byName[entry.exerciseName.toLowerCase()]}
                        onShowInfo={setInfoItem}
                      />
                    );
                  }
                  const missing = needsUnavailableEquipment(entry, currentGym, equipment);
                  return (
                    <View key={`${entry.exerciseName}-${i}`}>
                      {missing && (
                        <View
                          style={{
                            backgroundColor: colors.transparent,
                            borderRadius: 8,
                            padding: 8,
                            marginBottom: 4,
                            borderWidth: 1,
                            borderColor: colors.warning,
                          }}
                        >
                          <Text
                            style={{
                              color: colors.warning,
                              fontSize: 12,
                              fontWeight: "600",
                            }}
                          >
                            Needs {missing} - not at {currentGym?.name}
                          </Text>
                        </View>
                      )}
                      <ExerciseBlock
                        entry={entry}
                        exerciseIndex={i}
                        onUpdateExercise={updateExercise}
                        onRemoveExercise={removeExercise}
                        asset={byName[entry.exerciseName.toLowerCase()]}
                        onShowInfo={setInfoItem}
                        doneSets={done[i] ?? []}
                        onToggleSetDone={(si) => toggleSetDone(i, si)}
                        onSetRemoved={(si) => onSetRemoved(i, si)}
                      />
                    </View>
                  );
                })}

                <AppButton variant="secondary" onPress={() => setShowExercisePicker(true)}>
                  <Text style={brandText()}>+ Add exercise</Text>
                </AppButton>
              </>
            )}
          </>
        )}

        <ExercisePicker
          visible={showExercisePicker}
          onSelect={addExercise}
          onClose={() => setShowExercisePicker(false)}
        />

        <ExerciseInfoSheet item={infoItem} onClose={() => setInfoItem(null)} />

        <TemplatePicker
          visible={showTemplatePicker}
          onSelect={handleTemplateSelect}
          onClose={() => setShowTemplatePicker(false)}
        />

        <ScheduleSetup visible={showScheduleSetup} onClose={() => setShowScheduleSetup(false)} />

        <OptionsSheet
          visible={showOptions}
          title="Workout options"
          onClose={() => setShowOptions(false)}
          options={[
            { label: "Load template", onPress: () => setShowTemplatePicker(true) },
            { label: "Save as template", onPress: saveAsTemplate },
            { label: "Discard workout", destructive: true, onPress: confirmDiscard },
          ]}
        >
          <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 8 }}>Rest time</Text>
          <View style={{ flexDirection: "row", gap: 6, marginVertical: 8 }}>
            {REST_PRESETS.map((p) => (
              <SheetChip
                key={p}
                label={`${p}s`}
                accessibilityLabel={`Rest ${p} seconds`}
                selected={restTimer.duration === p}
                onPress={() => restTimer.setDuration(p)}
              />
            ))}
          </View>
        </OptionsSheet>
      </ScrollView>

      {active && (
        <>
          <RestTimer timer={restTimer} />
          <View
            style={{
              paddingHorizontal: spacing.screen,
              paddingVertical: spacing.sm,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            }}
          >
            <AppButton onPress={finishWorkout} style={{ minHeight: 56 }}>
              <View style={{ alignItems: "center" }}>
                <Text style={{ color: colors.onBrand, fontSize: 17, fontWeight: "800" }}>
                  {editingWorkout ? "Save changes" : "Finish workout"}
                </Text>
                <Text style={{ color: colors.onBrand, fontSize: 13, marginTop: 2 }}>
                  {plural(exercises.length, "exercise")} · {plural(setCount, "set")} ·{" "}
                  {formatVolume(calculateTotalVolume())} {weightUnit}
                </Text>
              </View>
            </AppButton>
          </View>
        </>
      )}
    </View>
  );
}

/** Time since the workout started, ticking every second. */
function ElapsedTime({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const total = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  const text = h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
  return (
    <Text
      accessibilityLabel={`Workout time ${text}`}
      style={{
        color: colors.textSecondary,
        fontSize: fontSizes.md,
        fontWeight: "700",
        fontVariant: ["tabular-nums"],
      }}
    >
      {text}
    </Text>
  );
}

type WorkoutDraft = {
  title: string;
  exercises: ExerciseEntry[];
  done: boolean[][];
  startTime: number | null;
  editingWorkout: Workout | null;
};

const brandText = () =>
  ({ color: colors.brand, fontSize: fontSizes.sm, fontWeight: "700" }) as const;

function formatVolume(v: number): string {
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return `${v}`;
}

function needsUnavailableEquipment(
  entry: ExerciseEntry,
  currentGym: Gym | null,
  equipment: Record<string, string>,
): string | null {
  if (!currentGym) return null;
  const eq = equipment[entry.exerciseName.toLowerCase()];
  if (!eq) return null;
  const asset = {
    name: entry.exerciseName,
    primaryMuscle: "",
    secondaryMuscles: [],
    category: "compound",
    equipment: eq,
  } as ExerciseAsset;
  return isExerciseAvailable(asset, currentGym.equipment) ? null : eq;
}
