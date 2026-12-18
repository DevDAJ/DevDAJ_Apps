import * as Haptics from "expo-haptics";
import { getCalendars } from "expo-localization";
import { useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useAppStore } from "../../lib/store";
import { formatTimeOfDay, from24, parseWheelInput, to24 } from "../../lib/timeOfDay";
import { colors } from "../../lib/theme";
import type { TimeFormat } from "../../lib/types";

const ITEM_HEIGHT = 40;
const VISIBLE_ITEMS = 3;
const PICKER_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;
const PAD_ITEMS = 1;

type WheelItem = { label: string; value: number | "AM" | "PM" };

export function uses24HourClock(): boolean {
  return getCalendars()[0]?.uses24hourClock ?? false;
}

export function resolveUse24(format: TimeFormat): boolean {
  return format === "24h" ? true : format === "12h" ? false : uses24HourClock();
}

export function formatTime(
  hour: number,
  minute: number,
  use24 = resolveUse24(useAppStore.getState().timeFormat),
): string {
  return formatTimeOfDay(hour, minute, use24);
}

function WheelColumn({
  items,
  selectedValue,
  onCommit,
  disabled,
  label,
  editable,
  parseInput,
}: {
  items: WheelItem[];
  selectedValue: WheelItem["value"];
  onCommit: (value: WheelItem["value"]) => void;
  disabled?: boolean;
  label: string;
  editable?: boolean;
  parseInput?: (text: string) => WheelItem["value"] | undefined;
}) {
  const ref = useRef<ScrollView>(null);
  const dragging = useRef(false);
  const lastCommitted = useRef<WheelItem["value"]>(selectedValue);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const indexFor = (value: WheelItem["value"]) => {
    const idx = items.findIndex((item) => item.value === value);
    return idx >= 0 ? idx : 0;
  };

  useEffect(() => {
    lastCommitted.current = selectedValue;
    if (dragging.current) return;
    const y = indexFor(selectedValue) * ITEM_HEIGHT;
    ref.current?.scrollTo({ y, animated: false });
  }, [selectedValue, items]);

  const commitIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(index, items.length - 1));
    const value = items[clamped]?.value ?? selectedValue;
    if (value === lastCommitted.current) return;
    lastCommitted.current = value;
    onCommit(value);
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const step = (delta: number) => {
    const current = indexFor(lastCommitted.current);
    const next = (current + delta + items.length) % items.length;
    ref.current?.scrollTo({ y: next * ITEM_HEIGHT, animated: true });
    commitIndex(next);
  };

  const selectedLabel = items[indexFor(selectedValue)]?.label ?? "";

  const startEditing = () => {
    if (disabled || !editable) return;
    setDraft(selectedLabel);
    setEditing(true);
  };

  const finishEditing = (commit: boolean) => {
    if (!editing) return;
    if (commit && parseInput) {
      const parsed = parseInput(draft);
      if (parsed !== undefined && parsed !== lastCommitted.current) {
        const nextIndex = indexFor(parsed);
        lastCommitted.current = parsed;
        onCommit(parsed);
        ref.current?.scrollTo({ y: nextIndex * ITEM_HEIGHT, animated: false });
        void Haptics.selectionAsync().catch(() => undefined);
      }
    }
    setEditing(false);
  };

  return (
    <View style={{ flex: 1, height: PICKER_HEIGHT }}>
      <ScrollView
        ref={ref}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEnabled={!disabled && !editing}
        contentOffset={{ x: 0, y: indexFor(selectedValue) * ITEM_HEIGHT }}
        contentContainerStyle={{ paddingVertical: PAD_ITEMS * ITEM_HEIGHT }}
        onScrollBeginDrag={() => {
          dragging.current = true;
        }}
        onScrollEndDrag={(e) => {
          dragging.current = false;
          const velocity = Math.abs(e.nativeEvent.velocity?.y ?? 0);
          if (velocity < 0.05) {
            commitIndex(Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT));
          }
        }}
        onMomentumScrollEnd={(e) => {
          dragging.current = false;
          commitIndex(Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT));
        }}
        accessibilityLabel={label}
        accessibilityRole="adjustable"
        accessibilityValue={{ text: selectedLabel }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => {
          if (disabled) return;
          if (e.nativeEvent.actionName === "increment") step(1);
          if (e.nativeEvent.actionName === "decrement") step(-1);
        }}
      >
        {items.map((item, index) => {
          const selected = item.value === selectedValue;
          return (
            <TouchableOpacity
              key={`${label}-${String(item.value)}-${index}`}
              activeOpacity={0.8}
              disabled={disabled}
              onPress={() => {
                if (selected && editable && !disabled) {
                  startEditing();
                  return;
                }
                ref.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: true });
                commitIndex(index);
              }}
              style={{
                height: ITEM_HEIGHT,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  color: selected ? colors.text : colors.textMuted,
                  fontSize: selected ? 22 : 18,
                  fontWeight: selected ? "700" : "500",
                  opacity: editing && selected ? 0 : 1,
                }}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {editing ? (
        <TextInput
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/[^0-9]/g, "").slice(0, 2))}
          onSubmitEditing={() => finishEditing(true)}
          onBlur={() => finishEditing(true)}
          keyboardType="number-pad"
          maxLength={2}
          autoFocus
          selectTextOnFocus
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: PAD_ITEMS * ITEM_HEIGHT,
            height: ITEM_HEIGHT,
            color: colors.text,
            fontSize: 22,
            fontWeight: "700",
            textAlign: "center",
            paddingVertical: 0,
          }}
        />
      ) : null}
    </View>
  );
}

export function TimeWheelPicker(props: {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
  disabled?: boolean;
}) {
  const timeFormat = useAppStore((s) => s.timeFormat);
  const use24 = resolveUse24(timeFormat);
  const [minuteValue, setMinuteValue] = useState(props.minute);

  useEffect(() => {
    setMinuteValue(props.minute);
  }, [props.minute]);

  const minuteItems: WheelItem[] = Array.from({ length: 60 }, (_, i) => ({
    value: i,
    label: String(i).padStart(2, "0"),
  }));
  const parseMinute = (text: string): WheelItem["value"] | undefined =>
    parseWheelInput(text, 0, 59);

  if (use24) {
    const hourItems: WheelItem[] = Array.from({ length: 24 }, (_, i) => ({
      value: i,
      label: String(i).padStart(2, "0"),
    }));
    const parseHour = (text: string): WheelItem["value"] | undefined =>
      parseWheelInput(text, 0, 23);
    return (
      <View style={{ height: PICKER_HEIGHT, opacity: props.disabled ? 0.5 : 1 }}>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: PAD_ITEMS * ITEM_HEIGHT,
            height: ITEM_HEIGHT,
            backgroundColor: colors.surfaceRaised,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", height: PICKER_HEIGHT }}>
          <WheelColumn
            label="Hour"
            items={hourItems}
            selectedValue={props.hour}
            disabled={props.disabled}
            editable
            parseInput={parseHour}
            onCommit={(value) => props.onChange(Number(value), minuteValue)}
          />
          <Text
            style={{
              color: colors.text,
              fontSize: 22,
              fontWeight: "700",
              width: 18,
              textAlign: "center",
              marginTop: -2,
            }}
          >
            :
          </Text>
          <WheelColumn
            label="Minute"
            items={minuteItems}
            selectedValue={minuteValue}
            disabled={props.disabled}
            editable
            parseInput={parseMinute}
            onCommit={(value) => {
              const nextMinute = Number(value);
              setMinuteValue(nextMinute);
              props.onChange(props.hour, nextMinute);
            }}
          />
        </View>
      </View>
    );
  }

  const { h12, period } = from24(props.hour);
  const hourItems: WheelItem[] = Array.from({ length: 12 }, (_, i) => {
    const value = i + 1;
    return { value, label: String(value) };
  });
  const periodItems: WheelItem[] = [
    { value: "AM", label: "AM" },
    { value: "PM", label: "PM" },
  ];
  const parseHour = (text: string): WheelItem["value"] | undefined => parseWheelInput(text, 1, 12);

  return (
    <View style={{ height: PICKER_HEIGHT, opacity: props.disabled ? 0.5 : 1 }}>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: PAD_ITEMS * ITEM_HEIGHT,
          height: ITEM_HEIGHT,
          backgroundColor: colors.surfaceRaised,
          borderRadius: 10,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", height: PICKER_HEIGHT }}>
        <WheelColumn
          label="Hour"
          items={hourItems}
          selectedValue={h12}
          disabled={props.disabled}
          editable
          parseInput={parseHour}
          onCommit={(value) => props.onChange(to24(Number(value), period), minuteValue)}
        />
        <Text
          style={{
            color: colors.text,
            fontSize: 22,
            fontWeight: "700",
            width: 18,
            textAlign: "center",
            marginTop: -2,
          }}
        >
          :
        </Text>
        <WheelColumn
          label="Minute"
          items={minuteItems}
          selectedValue={minuteValue}
          disabled={props.disabled}
          editable
          parseInput={parseMinute}
          onCommit={(value) => {
            const nextMinute = Number(value);
            setMinuteValue(nextMinute);
            props.onChange(props.hour, nextMinute);
          }}
        />
        <WheelColumn
          label="AM or PM"
          items={periodItems}
          selectedValue={period}
          disabled={props.disabled}
          onCommit={(value) => props.onChange(to24(h12, value as "AM" | "PM"), minuteValue)}
        />
      </View>
    </View>
  );
}
