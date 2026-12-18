import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { colors, radii } from "../../lib/theme";
import type { Workout } from "../../lib/types";
import { fromDateTimeText, toDateTimeText } from "../../lib/workoutDraft";

/** Start date, time and duration of a past session being edited. Only valid values reach onChange. */
// shortcut: plain text fields, swap for a native date/time picker if typing dates proves clumsy.
export function SessionTimeFields({
  workout,
  onChange,
}: {
  workout: Workout;
  onChange: (updates: Pick<Workout, "date" | "duration">) => void;
}) {
  const initial = toDateTimeText(workout.date);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [minutes, setMinutes] = useState(String(Math.round(workout.duration / 60)));

  const iso = fromDateTimeText(date, time);
  const mins = /^\d{1,4}$/.test(minutes.trim()) ? Number(minutes) : null;

  const update = (next: { date?: string; time?: string; minutes?: string }) => {
    const d = next.date ?? date;
    const t = next.time ?? time;
    const m = next.minutes ?? minutes;
    if (next.date !== undefined) setDate(d);
    if (next.time !== undefined) setTime(t);
    if (next.minutes !== undefined) setMinutes(m);
    const parsed = fromDateTimeText(d, t);
    if (parsed && /^\d{1,4}$/.test(m.trim())) onChange({ date: parsed, duration: Number(m) * 60 });
  };

  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Field
        label="Date"
        value={date}
        placeholder="YYYY-MM-DD"
        invalid={!iso}
        onChangeText={(v) => update({ date: v })}
        flex={1.4}
      />
      <Field
        label="Start"
        value={time}
        placeholder="HH:MM"
        invalid={!iso}
        onChangeText={(v) => update({ time: v })}
        flex={1}
      />
      <Field
        label="Minutes"
        value={minutes}
        placeholder="0"
        invalid={mins === null}
        onChangeText={(v) => update({ minutes: v })}
        flex={1}
        numeric
      />
    </View>
  );
}

function Field({
  label,
  value,
  placeholder,
  invalid,
  onChangeText,
  flex,
  numeric,
}: {
  label: string;
  value: string;
  placeholder: string;
  invalid: boolean;
  onChangeText: (v: string) => void;
  flex: number;
  numeric?: boolean;
}) {
  return (
    <View style={{ flex }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={numeric ? "number-pad" : "numbers-and-punctuation"}
        accessibilityLabel={`Session ${label.toLowerCase()}`}
        style={{
          minHeight: 44,
          paddingHorizontal: 10,
          color: colors.text,
          fontSize: 15,
          borderWidth: 1,
          borderColor: invalid ? colors.danger : colors.border,
          borderRadius: radii.sm,
        }}
      />
    </View>
  );
}
