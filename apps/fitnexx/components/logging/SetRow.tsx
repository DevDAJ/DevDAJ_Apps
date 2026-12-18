import { forwardRef, useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import type { TextStyle } from "react-native";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { colors } from "../../lib/theme";
import type { WorkoutSet } from "../../lib/types";

export const DecimalInput = forwardRef<
  TextInput,
  {
    value: number | undefined;
    onValueChange: (v: number | undefined) => void;
    placeholder: string;
    style: TextStyle;
    allowUndefined?: boolean;
  } & Omit<ComponentProps<typeof TextInput>, "value" | "onChangeText" | "style" | "placeholder">
>(function DecimalInput(
  { value, onValueChange, placeholder, style, allowUndefined, ...rest },
  ref,
) {
  const [text, setText] = useState(value ? String(value) : "");

  useEffect(() => {
    const parsed = parseFloat(text.replace(",", "."));
    // 0 counts as empty so "0" while typing "0.5" is kept.
    const current = parsed > 0 ? parsed : undefined;
    const prop = value && value > 0 ? value : undefined;
    if (current !== prop) {
      setText(prop ? String(prop) : "");
    }
  }, [value]);

  return (
    <TextInput
      ref={ref}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      value={text}
      onChangeText={(t) => {
        setText(t);
        const parsed = parseFloat(t.replace(",", "."));
        if (allowUndefined) {
          onValueChange(Number.isFinite(parsed) ? parsed : undefined);
        } else {
          onValueChange(Number.isFinite(parsed) ? parsed : 0);
        }
      }}
      style={style}
      {...rest}
    />
  );
});

export function SetRow({
  set,
  index,
  onUpdate,
  onRemove,
  showRemove,
}: {
  set: WorkoutSet;
  index: number;
  onUpdate: (updates: Partial<WorkoutSet>) => void;
  onRemove: () => void;
  showRemove: boolean;
}) {
  const repsRef = useRef<TextInput>(null);
  const rpeRef = useRef<TextInput>(null);
  const [showNotes, setShowNotes] = useState(Boolean(set.notes));

  const inputStyle: TextStyle = {
    backgroundColor: colors.surfaceRaised,
    borderRadius: 8,
    padding: 8,
    color: colors.text,
    fontSize: 14,
    textAlign: "center",
    borderWidth: 1,
    borderColor: colors.border,
  };

  return (
    <View style={{ paddingVertical: 6 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 13,
            width: 24,
            textAlign: "center",
          }}
        >
          {index + 1}
        </Text>

        <DecimalInput
          placeholder="0"
          keyboardType="decimal-pad"
          returnKeyType="next"
          selectTextOnFocus
          value={set.weight}
          onValueChange={(v) => onUpdate({ weight: v ?? 0 })}
          onSubmitEditing={() => repsRef.current?.focus()}
          style={{ ...inputStyle, width: 65 }}
        />

        <TextInput
          ref={repsRef}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          returnKeyType="next"
          selectTextOnFocus
          value={set.reps > 0 ? String(set.reps) : ""}
          onChangeText={(t) => onUpdate({ reps: parseInt(t, 10) || 0 })}
          onSubmitEditing={() => rpeRef.current?.focus()}
          style={{ ...inputStyle, width: 55 }}
        />

        <DecimalInput
          ref={rpeRef}
          placeholder="RPE"
          keyboardType="decimal-pad"
          returnKeyType="done"
          selectTextOnFocus
          value={set.rpe}
          allowUndefined
          onValueChange={(v) => onUpdate({ rpe: v ?? undefined })}
          onSubmitEditing={(e) => e.currentTarget.blur()}
          style={{ ...inputStyle, width: 50 }}
        />

        <TouchableOpacity
          onPress={() => setShowNotes((v) => !v)}
          hitSlop={8}
          style={{ paddingHorizontal: 2 }}
        >
          <Text
            style={{
              color: set.notes ? colors.brand : colors.textMuted,
              fontSize: 16,
              fontWeight: "700",
            }}
          >
            ✎
          </Text>
        </TouchableOpacity>

        <View style={{ flex: 1 }} />

        {set.isPr && (
          <View
            style={{
              backgroundColor: colors.warning,
              borderRadius: 6,
              paddingHorizontal: 6,
              paddingVertical: 2,
            }}
          >
            <Text style={{ color: colors.onBrand, fontSize: 10, fontWeight: "800" }}>PR</Text>
          </View>
        )}

        {showRemove && (
          <TouchableOpacity onPress={onRemove}>
            <Text
              style={{
                color: colors.danger,
                fontSize: 18,
                paddingHorizontal: 4,
              }}
            >
              ×
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {(showNotes || set.notes) && (
        <TextInput
          placeholder="Notes (e.g. paused 3s at the bottom)"
          placeholderTextColor={colors.textMuted}
          value={set.notes ?? ""}
          onChangeText={(t) => onUpdate({ notes: t || undefined })}
          multiline
          style={{
            backgroundColor: colors.surfaceRaised,
            borderRadius: 8,
            padding: 8,
            marginTop: 6,
            marginLeft: 32,
            color: colors.textSecondary,
            fontSize: 13,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
      )}
    </View>
  );
}
