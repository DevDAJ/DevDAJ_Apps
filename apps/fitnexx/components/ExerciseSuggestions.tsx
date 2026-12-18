import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { callAI } from "../lib/ai";
import { getScoreColor } from "../lib/analysis/hypertrophyScore";
import { suggestExercises } from "../lib/analysis/suggestions";
import { useAppStore } from "../lib/store";
import { plural } from "../lib/format";
import { colors, fontSizes, radii, spacing } from "../lib/theme";
import type { ExerciseSuggestion } from "../lib/types";
import { showDialog } from "./shared/Dialog";
import { AppButton, Card, SectionLabel } from "./shared/ui";

/** `collapsed` shows a one-line summary (used mid-workout) that expands on tap. */
export function ExerciseSuggestions({ collapsed = false }: { collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const workouts = useAppStore((s) => s.workouts);
  const currentGym = useAppStore((s) => s.currentGym);
  const weightUnit = useAppStore((s) => s.weightUnit);
  const isPro = useAppStore((s) => s.isPro);
  const [suggestions, setSuggestions] = useState<ExerciseSuggestion[]>([]);
  const [aiSuggestion, setAISuggestion] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);

  useEffect(() => {
    if (workouts.length < 3) {
      setSuggestions([]);
      setAISuggestion("");
      return;
    }
    setAISuggestion("");
    let active = true;
    suggestExercises(workouts, weightUnit, currentGym?.equipment)
      .then((result) => {
        if (active) setSuggestions(result);
      })
      .catch(() => {
        if (active) setSuggestions([]);
      });
    return () => {
      active = false;
    };
  }, [workouts, weightUnit, currentGym]);

  const askAI = async () => {
    setLoadingAI(true);
    try {
      const recentWorkouts = workouts.slice(0, 8).map((workout) => ({
        date: workout.date,
        title: workout.title,
        exercises: workout.exercises.map((exercise) => ({
          name: exercise.exerciseName,
          sets: exercise.sets.length,
        })),
      }));
      const response = await callAI([
        {
          role: "system",
          content:
            "You are a concise strength-training assistant. Based only on the supplied summary, recommend three exercises with a short reason and sets/reps. Respect available equipment. Do not diagnose or treat injuries.",
        },
        {
          role: "user",
          content: JSON.stringify({
            recentWorkouts,
            localAnalysis: suggestions,
            availableEquipment: currentGym?.equipment ?? null,
            weightUnit,
          }),
        },
      ]);
      setAISuggestion(response.content.trim());
    } catch (error) {
      showDialog(
        "AI suggestion unavailable",
        error instanceof Error ? error.message : "Check your AI settings and try again.",
      );
    } finally {
      setLoadingAI(false);
    }
  };

  if (suggestions.length === 0) return null;

  const title = currentGym ? `Suggestions at ${currentGym.name}` : "Suggestions";
  const muscles = suggestions.map((x) => x.muscle).join(", ");

  if (collapsed && !open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${muscles}`}
        accessibilityHint="Shows the suggestions"
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          minHeight: 48,
          paddingHorizontal: spacing.lg,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.xl,
        }}
      >
        <Ionicons name="bulb-outline" size={18} color={colors.textMuted} />
        <Text style={{ flex: 1, color: colors.textSecondary, fontSize: 14 }} numberOfLines={1}>
          <Text style={{ color: colors.text, fontWeight: "600" }}>{title}</Text> · {muscles}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
    );
  }

  return (
    <Card>
      <Pressable
        onPress={collapsed ? () => setOpen(false) : undefined}
        disabled={!collapsed}
        accessibilityRole={collapsed ? "button" : "header"}
        accessibilityHint={collapsed ? "Hides the suggestions" : undefined}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: spacing.sm,
        }}
      >
        <SectionLabel>{title}</SectionLabel>
        {collapsed ? <Ionicons name="chevron-up" size={18} color={colors.textMuted} /> : null}
      </Pressable>
      {suggestions.map((s) => (
        <View key={s.muscle} style={{ marginBottom: 10 }}>
          <Text
            style={{
              color: colors.text,
              fontSize: fontSizes.sm,
              fontWeight: "600",
            }}
          >
            {s.muscle}{" "}
            <Text style={{ color: colors.textSecondary, fontWeight: "400" }}>
              {` · ${s.reason}`}
            </Text>
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: fontSizes.xs,
              marginTop: 2,
            }}
          >
            <Text style={{ color: getScoreColor(s.score), fontWeight: "600" }}>
              {s.scoreLabel} {s.score}/100
            </Text>
            {` | ${plural(s.weeklySets, "set")} per week`}
          </Text>
          {s.plateau && (
            <Text
              style={{
                color: colors.warning,
                fontSize: fontSizes.xs,
                marginTop: 2,
              }}
            >
              Plateau: {s.plateau.exerciseName} for{" "}
              {plural(s.plateau.sessionsSinceProgress, "session")}
            </Text>
          )}
          <Text style={{ color: colors.brand, fontSize: 13, marginTop: 2 }}>
            Try:{" "}
            {s.exercises.map((e, i) => (
              <Text key={e.name}>
                {e.name}
                {["body only", "bodyweight", "body weight"].includes(
                  e.equipment?.trim().toLowerCase() ?? "",
                )
                  ? " (bodyweight)"
                  : ""}
                {i < s.exercises.length - 1 ? ", " : ""}
              </Text>
            ))}
          </Text>
        </View>
      ))}
      {aiSuggestion ? (
        <View
          style={{
            backgroundColor: colors.transparent,
            borderColor: colors.borderStrong,
            borderRadius: radii.xl,
            borderWidth: 1,
            marginTop: 4,
            padding: spacing.md,
          }}
        >
          <Text
            style={{
              color: colors.brand,
              fontSize: 12,
              fontWeight: "700",
              marginBottom: 6,
            }}
          >
            AI SUGGESTION
          </Text>
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {aiSuggestion}
          </Text>
          <Text
            style={{
              color: colors.textMuted,
              fontSize: 12,
              marginTop: spacing.sm,
            }}
          >
            General training guidance, not medical advice.
          </Text>
        </View>
      ) : null}
      {isPro ? (
        <AppButton
          variant="secondary"
          disabled={loadingAI}
          onPress={askAI}
          style={{ borderColor: colors.brand, marginTop: spacing.sm }}
        >
          {loadingAI ? (
            <ActivityIndicator color={colors.brand} />
          ) : (
            <Text style={{ color: colors.brand, fontSize: 13, fontWeight: "700" }}>
              Ask AI for smarter suggestions
            </Text>
          )}
        </AppButton>
      ) : (
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: spacing.sm }}>
          AI suggestions are a Fitnexx Pro feature.
        </Text>
      )}
    </Card>
  );
}
