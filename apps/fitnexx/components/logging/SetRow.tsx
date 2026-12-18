import { Ionicons } from "@expo/vector-icons";
import { forwardRef, useEffect, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import type { TextStyle } from "react-native";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fontSizes, radii } from "../../lib/theme";
import { SET_TYPE_LABELS } from "../../lib/types";
import type { SetType, WorkoutSet } from "../../lib/types";
import { AppButton } from "../shared/ui";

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

export type SheetOption = { label: string; onPress: () => void; destructive?: boolean };

/** Bottom sheet of actions (same pattern as the Meals "Add food" chooser). */
export function OptionsSheet({
  visible,
  title,
  options,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  options: SheetOption[];
  onClose: () => void;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={onClose}
        style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" }}
      >
        <View
          onStartShouldSetResponder={() => true}
          style={{
            backgroundColor: colors.surfaceRaised,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: insets.bottom + 20,
            gap: 4,
          }}
        >
          <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: "800" }}>
            {title}
          </Text>
          {children}
          {options.map((o) => (
            <AppButton
              key={o.label}
              variant="ghost"
              onPress={() => {
                onClose();
                // iOS ignores a modal or alert presented while this sheet is still closing.
                setTimeout(o.onPress, 350);
              }}
              style={{ alignItems: "flex-start", paddingHorizontal: 0 }}
            >
              <Text
                style={{
                  color: o.destructive ? colors.danger : colors.brand,
                  fontSize: fontSizes.md,
                  fontWeight: "700",
                }}
              >
                {o.label}
              </Text>
            </AppButton>
          ))}
          <AppButton variant="secondary" onPress={onClose}>
            Cancel
          </AppButton>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

/** Outlined choice chip used inside option sheets. */
export function SheetChip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      style={{
        minHeight: 44,
        paddingHorizontal: 12,
        justifyContent: "center",
        borderRadius: radii.full,
        borderWidth: 1,
        borderColor: selected ? colors.brand : colors.border,
      }}
    >
      <Text
        style={{
          color: selected ? colors.brand : colors.textSecondary,
          fontSize: 13,
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const NOTE_CHIPS = ["Paused", "Slow tempo", "Felt easy", "Felt heavy", "Pain"];

/** Bottom sheet for one set's note: free text plus quick chips, saved only on Save. */
export function NoteSheet({
  visible,
  title,
  note,
  onSave,
  onClose,
}: {
  visible: boolean;
  title: string;
  note: string | undefined;
  onSave: (note: string | undefined) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(note ?? "");

  useEffect(() => {
    if (visible) setDraft(note ?? "");
  }, [visible, note]);

  const toggleChip = (chip: string) => {
    const parts = draft
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const next = parts.includes(chip) ? parts.filter((p) => p !== chip) : [...parts, chip];
    setDraft(next.join(", "));
  };

  const save = (value: string) => {
    onSave(value.trim() || undefined);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Close note"
          style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" }}
        >
          <View
            onStartShouldSetResponder={() => true}
            style={{
              backgroundColor: colors.surfaceRaised,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 20,
              paddingBottom: insets.bottom + 20,
              gap: 12,
            }}
          >
            <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: "800" }}>
              {title}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {NOTE_CHIPS.map((chip) => (
                <SheetChip
                  key={chip}
                  label={chip}
                  selected={draft
                    .split(",")
                    .map((p) => p.trim())
                    .includes(chip)}
                  onPress={() => toggleChip(chip)}
                />
              ))}
            </View>
            <TextInput
              autoFocus={!note}
              multiline
              value={draft}
              onChangeText={setDraft}
              placeholder="Anything to remember about this set?"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={title}
              style={{
                minHeight: 88,
                textAlignVertical: "top",
                color: colors.text,
                fontSize: fontSizes.md,
                padding: 12,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radii.lg,
              }}
            />
            <AppButton onPress={() => save(draft)}>Save note</AppButton>
            {note ? (
              <AppButton variant="ghost" onPress={() => save("")}>
                <Text style={{ color: colors.danger, fontSize: fontSizes.sm, fontWeight: "700" }}>
                  Remove note
                </Text>
              </AppButton>
            ) : (
              <AppButton variant="ghost" onPress={onClose}>
                Cancel
              </AppButton>
            )}
          </View>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SetRow({
  set,
  index,
  onUpdate,
  onRemove,
  showRemove,
  placeholderWeight,
  placeholderReps,
  done,
  onToggleDone,
}: {
  set: WorkoutSet;
  index: number;
  onUpdate: (updates: Partial<WorkoutSet>) => void;
  onRemove: () => void;
  showRemove: boolean;
  placeholderWeight: string;
  placeholderReps: string;
  done: boolean;
  onToggleDone: () => void;
}) {
  const repsRef = useRef<TextInput>(null);
  const rpeRef = useRef<TextInput>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const n = index + 1;
  const subline = [set.setType !== "normal" ? SET_TYPE_LABELS[set.setType] : null, set.notes]
    .filter(Boolean)
    .join(" · ");

  const inputStyle: TextStyle = {
    backgroundColor: colors.transparent,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 4,
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
    // Underline instead of a box keeps a set row quiet: four boxes per row read as a form.
    borderBottomWidth: 1,
    borderColor: colors.border,
  };

  return (
    <View style={{ paddingVertical: 6 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        }}
      >
        <Pressable
          onLongPress={() => setShowOptions(true)}
          accessibilityRole="button"
          accessibilityLabel={`Set ${n}`}
          accessibilityHint="Long press for set options"
          style={{ width: 24, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>{n}</Text>
        </Pressable>

        <View style={{ flexDirection: "row", gap: 6, opacity: done ? 0.6 : 1 }}>
          <DecimalInput
            placeholder={placeholderWeight}
            accessibilityLabel={`Set ${n} weight`}
            keyboardType="decimal-pad"
            returnKeyType="next"
            selectTextOnFocus
            value={set.weight}
            onValueChange={(v) => onUpdate({ weight: v ?? 0 })}
            onSubmitEditing={() => repsRef.current?.focus()}
            style={{ ...inputStyle, width: 60 }}
          />

          <TextInput
            ref={repsRef}
            placeholder={placeholderReps}
            accessibilityLabel={`Set ${n} reps`}
            placeholderTextColor={colors.textMuted}
            keyboardType="number-pad"
            returnKeyType="next"
            selectTextOnFocus
            value={set.reps > 0 ? String(set.reps) : ""}
            onChangeText={(t) => onUpdate({ reps: parseInt(t, 10) || 0 })}
            onSubmitEditing={() => rpeRef.current?.focus()}
            style={{ ...inputStyle, width: 50 }}
          />

          <DecimalInput
            ref={rpeRef}
            placeholder="RPE"
            accessibilityLabel={`Set ${n} effort (RPE)`}
            keyboardType="decimal-pad"
            returnKeyType="done"
            selectTextOnFocus
            value={set.rpe}
            allowUndefined
            onValueChange={(v) => onUpdate({ rpe: v ?? undefined })}
            onSubmitEditing={(e) => e.currentTarget.blur()}
            style={{ ...inputStyle, width: 46 }}
          />
        </View>

        <TouchableOpacity
          onPress={() => setEditingNote(true)}
          accessibilityRole="button"
          accessibilityLabel={set.notes ? `Edit note for set ${n}` : `Add note to set ${n}`}
          hitSlop={{ left: 6, right: 6 }}
          style={{ width: 32, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons
            name={set.notes ? "document-text" : "create-outline"}
            size={22}
            color={set.notes ? colors.brand : colors.textMuted}
          />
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
            <Text style={{ color: colors.onBrand, fontSize: 12, fontWeight: "800" }}>PR</Text>
          </View>
        )}

        <TouchableOpacity
          onPress={onToggleDone}
          accessibilityRole="button"
          accessibilityLabel={done ? `Set ${n} done` : `Mark set ${n} done`}
          accessibilityState={{ checked: done }}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons
            name={done ? "checkmark-circle" : "checkmark-circle-outline"}
            size={24}
            color={done ? colors.success : colors.textMuted}
          />
        </TouchableOpacity>
      </View>

      {subline ? (
        <Pressable
          onPress={() => setEditingNote(true)}
          accessibilityRole="button"
          accessibilityLabel={`${subline}. Edit note for set ${n}`}
          style={{
            marginLeft: 30,
            minHeight: 32,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Ionicons name="document-text-outline" size={14} color={colors.textMuted} />
          <Text style={{ flex: 1, color: colors.textMuted, fontSize: 13 }} numberOfLines={2}>
            {subline}
          </Text>
        </Pressable>
      ) : null}

      <NoteSheet
        visible={editingNote}
        title={`Set ${n} note`}
        note={set.notes}
        onSave={(notes) => onUpdate({ notes })}
        onClose={() => setEditingNote(false)}
      />

      <OptionsSheet
        visible={showOptions}
        title={`Set ${n}`}
        onClose={() => setShowOptions(false)}
        options={[
          { label: set.notes ? "Edit note" : "Add note", onPress: () => setEditingNote(true) },
          ...(showRemove ? [{ label: "Delete set", destructive: true, onPress: onRemove }] : []),
        ]}
      >
        <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 8 }}>Set type</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 8 }}>
          {(Object.keys(SET_TYPE_LABELS) as SetType[]).map((t) => (
            <SheetChip
              key={t}
              label={SET_TYPE_LABELS[t]}
              selected={set.setType === t}
              onPress={() => {
                onUpdate({ setType: t });
                setShowOptions(false);
              }}
            />
          ))}
        </View>
      </OptionsSheet>
    </View>
  );
}
