import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Image,
  Modal,
  Platform,
  ScrollView,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AISettingsCard } from "../../components/settings/AISettingsCard";
import { BugReportCard } from "../../components/settings/BugReportCard";
import {
  PassphraseModal,
  type PassphraseMode,
  type PassphraseValue,
} from "../../components/settings/PassphraseModal";
import { ProCard } from "../../components/settings/ProCard";
import { RecoveryKeyModal } from "../../components/settings/RecoveryKeyModal";
import { UsageHistory } from "../../components/settings/UsageHistory";
import {
  AppButton,
  AppTextInput,
  Card,
  ScreenTitle,
  SectionLabel,
} from "../../components/shared/ui";
import { formatTime, TimeWheelPicker } from "../../components/shared/TimeWheelPicker";
import { SyncSheet } from "../../components/sync/SyncSheet";
import { clearLegacyAIKeys } from "../../lib/ai";
import { ACTIVITY_LEVELS, fmtWeight } from "../../lib/bodyMetrics";
import { clearCache } from "../../lib/computationCache";
import {
  backupErrorMessage,
  exportEncryptedBackup,
  importLegacyBackup,
  keyStatus,
  pickBackupFile,
  restoreEncryptedBackup,
  setupEncryption,
  unlockEncryption,
} from "../../lib/export";
import { storage } from "../../lib/storage";
import { useAppStore } from "../../lib/store";
import { forgetSyncPeer, getSyncPeer } from "../../lib/sync";
import { getTelemetryConsent, setTelemetryConsent } from "../../lib/telemetry";
import { colors, radii, spacing } from "../../lib/theme";
import type {
  Appearance,
  BodyMetrics,
  HabitReminder,
  MetricsReminder,
  TimeFormat,
  WeightUnit,
} from "../../lib/types";
import { uses24HourClock } from "../../components/shared/TimeWheelPicker";
import { showDialog } from "../../components/shared/Dialog";

const DEFAULT_REMINDER: MetricsReminder = {
  enabled: false,
  frequency: "daily",
  weekday: 1,
  hour: 8,
  minute: 0,
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function GroupHeading({ children }: { children: string }) {
  return (
    <SectionLabel
      accessibilityRole="header"
      style={{ color: colors.textSecondary, marginTop: spacing.lg }}
    >
      {children}
    </SectionLabel>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const weightUnit = useAppStore((s) => s.weightUnit);
  const setWeightUnit = useAppStore((s) => s.setWeightUnit);
  const timeFormat = useAppStore((s) => s.timeFormat);
  const appearance = useAppStore((s) => s.appearance);
  const bodyMetrics = useAppStore((s) => s.bodyMetrics);
  const addBodyMetrics = useAppStore((s) => s.addBodyMetrics);
  const metricsReminder = useAppStore((s) => s.metricsReminder);
  const setMetricsReminder = useAppStore((s) => s.setMetricsReminder);
  const habitReminders = useAppStore((s) => s.habitReminders);
  const setHabitReminders = useAppStore((s) => s.setHabitReminders);

  const isLbs = weightUnit === "lbs";
  const latest = bodyMetrics[0] ?? null;

  const [showMetrics, setShowMetrics] = useState(false);
  const [mWeight, setMWeight] = useState("");
  const [mHeight, setMHeight] = useState("");
  const [mBodyFat, setMBodyFat] = useState("");
  const [mAge, setMAge] = useState("");
  const [mSex, setMSex] = useState<"male" | "female">("male");
  const [mActivity, setMActivity] = useState<BodyMetrics["activityLevel"]>("moderate");
  const [mTarget, setMTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [showSync, setShowSync] = useState(false);
  const [errorReporting, setErrorReporting] = useState(false);
  const [passphraseMode, setPassphraseMode] = useState<PassphraseMode | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<string | null>(null);

  useEffect(() => {
    void getTelemetryConsent().then(setErrorReporting);
  }, []);

  const toggleErrorReporting = (enabled: boolean) => {
    setErrorReporting(enabled);
    void setTelemetryConsent(enabled).catch(() => setErrorReporting(!enabled));
  };

  const reminder = metricsReminder ?? DEFAULT_REMINDER;

  const openMetricsSheet = () => {
    const base = latest;
    setMWeight(base ? String(Math.round(base.weight * (isLbs ? 2.20462 : 1))) : "");
    setMHeight(base ? String(base.height) : "");
    setMBodyFat(base?.bodyFat != null ? String(base.bodyFat) : "");
    setMAge(base ? String(base.age) : "");
    setMSex(base?.sex ?? "male");
    setMActivity(base?.activityLevel ?? "moderate");
    setMTarget(base?.targetWeight != null ? String(base.targetWeight) : "");
    setShowMetrics(true);
  };

  const saveBodyMetricsEntry = async () => {
    const w = parseFloat(mWeight);
    const h = parseFloat(mHeight);
    const age = parseInt(mAge, 10);
    if (!w || !h || !age) {
      showDialog("Missing data", "Enter weight, height, and age.");
      return;
    }
    const kg = isLbs ? w / 2.20462 : w;
    const metrics: BodyMetrics = {
      date: new Date().toISOString(),
      weight: kg,
      height: h,
      bodyFat: parseFloat(mBodyFat) || undefined,
      age,
      sex: mSex,
      targetWeight: parseFloat(mTarget) || undefined,
      activityLevel: mActivity,
    };
    await addBodyMetrics(metrics);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowMetrics(false);
  };

  const updateReminder = async (next: MetricsReminder, announce: boolean) => {
    setSaving(true);
    try {
      await setMetricsReminder(next);
      if (announce) {
        if (next.enabled) {
          showDialog(
            "Reminder set",
            `Fitnexx will remind you ${next.frequency}ly at ${formatTime(next.hour, next.minute)}.`,
          );
        } else {
          showDialog("Reminder off", "Your metrics reminder is turned off.");
        }
      }
    } catch {
      showDialog(
        "Notifications disabled",
        "Enable notifications for Fitnexx in your system settings to use reminders.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSetWeightUnit = async (unit: WeightUnit) => {
    await setWeightUnit(unit);
    clearCache();
  };

  const clearAllData = () => {
    void (async () => {
      const peer = await getSyncPeer();
      const peerWarning = peer
        ? " This phone is paired for sync. If the two phones sync again, the other phone will lose this data too."
        : "";
      showDialog(
        "Clear All Data",
        `This will permanently delete all workouts, templates, and settings. This cannot be undone.${peerWarning}`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async () => {
              await AsyncStorage.clear();
              await storage.clearSharedData();
              await clearLegacyAIKeys();
              await forgetSyncPeer();
              clearCache();
              useAppStore.getState().loadAll();
              showDialog("Done", "All data cleared.");
            },
          },
        ],
      );
    })();
  };

  const runExport = async () => {
    try {
      await exportEncryptedBackup();
    } catch (err) {
      showDialog("Export failed", backupErrorMessage(err));
    }
  };

  const handleExport = async () => {
    try {
      const status = await keyStatus();
      if (status === "unlocked") {
        await runExport();
        return;
      }
      setPassphraseMode(status === "none" ? "create" : "unlock");
    } catch (err) {
      showDialog("Export failed", backupErrorMessage(err));
    }
  };

  const finishRestore = async (
    text: string,
    unlock?: { passphrase: string } | { recoveryKey: string },
  ) => {
    await restoreEncryptedBackup(text, unlock);
    setPassphraseMode(null);
    setPendingRestore(null);
    showDialog("Done", "Backup merged into this device.");
  };

  const handlePassphraseSubmit = async (value: PassphraseValue) => {
    if (!passphraseMode) return;
    setBackupBusy(true);
    try {
      if (passphraseMode === "create" && value.passphrase) {
        const key = await setupEncryption(value.passphrase);
        setPassphraseMode(null);
        setRecoveryKey(key);
      } else if (passphraseMode === "unlock" && value.passphrase) {
        await unlockEncryption(value.passphrase);
        setPassphraseMode(null);
        await runExport();
      } else if (passphraseMode === "restore" && pendingRestore) {
        const unlock =
          value.recoveryKey !== undefined
            ? { recoveryKey: value.recoveryKey }
            : { passphrase: value.passphrase ?? "" };
        await finishRestore(pendingRestore, unlock);
      }
    } catch (err) {
      showDialog(
        passphraseMode === "restore" ? "Import failed" : "Export failed",
        backupErrorMessage(err),
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImport = async () => {
    try {
      const picked = await pickBackupFile();
      if (!picked) return;
      if (picked.kind === "legacy") {
        showDialog(
          "Import Data",
          "This replaces all data on this device with the contents of the backup file.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Import",
              style: "destructive",
              onPress: async () => {
                try {
                  await importLegacyBackup(picked.text);
                  showDialog("Done", "Data restored from backup.");
                } catch (err) {
                  showDialog("Import failed", backupErrorMessage(err));
                }
              },
            },
          ],
        );
        return;
      }
      if ((await keyStatus()) === "unlocked") {
        await finishRestore(picked.text);
      } else {
        setPendingRestore(picked.text);
        setPassphraseMode("restore");
      }
    } catch (err) {
      showDialog("Import failed", backupErrorMessage(err));
    }
  };

  const updateHabit = async (
    key: "training" | "mealLog",
    next: HabitReminder,
    announce: boolean,
  ) => {
    setSaving(true);
    try {
      await setHabitReminders({ ...habitReminders, [key]: next });
      if (announce) {
        if (next.enabled) {
          showDialog(
            "Reminder set",
            `Fitnexx will remind you to ${
              key === "training" ? "log workouts on training days" : "log meals"
            } at ${formatTime(next.hour, next.minute)}.`,
          );
        } else {
          showDialog("Reminder off", "That reminder is turned off.");
        }
      }
    } catch {
      showDialog(
        "Notifications disabled",
        "Enable notifications for Fitnexx in your system settings to use reminders.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingHorizontal: spacing.screen,
        paddingBottom: 100,
        gap: 12,
      }}
    >
      <ScreenTitle>Settings</ScreenTitle>

      <GroupHeading>Profile & body</GroupHeading>
      <Card
        style={{
          padding: spacing.lg,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <SectionLabel>Body metrics</SectionLabel>
          <TouchableOpacity
            onPress={openMetricsSheet}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={latest ? "Update body metrics" : "Add body metrics"}
            hitSlop={12}
          >
            <Text style={{ color: colors.brand, fontSize: 13, fontWeight: "700" }}>
              {latest ? "Update" : "+ Add"}
            </Text>
          </TouchableOpacity>
        </View>
        {latest ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <View>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Current</Text>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: 20,
                    fontWeight: "700",
                  }}
                >
                  {fmtWeight(latest.weight, isLbs)}
                </Text>
              </View>
              {latest.targetWeight != null && (
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>Goal</Text>
                  <Text
                    style={{
                      color: colors.success,
                      fontSize: 20,
                      fontWeight: "700",
                    }}
                  >
                    {fmtWeight(latest.targetWeight, isLbs)}
                  </Text>
                </View>
              )}
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Height</Text>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: 20,
                    fontWeight: "700",
                  }}
                >
                  {latest.height}cm
                </Text>
              </View>
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              {latest.bodyFat != null && `${latest.bodyFat}% body fat | `}
              {latest.age} years | {latest.sex === "male" ? "Male" : "Female"} |{" "}
              {ACTIVITY_LEVELS.find((l) => l.key === latest.activityLevel)?.label}
            </Text>
          </View>
        ) : (
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
            Add your weight, height, and activity level to get daily calorie estimates on Meals.
          </Text>
        )}

        {bodyMetrics.length > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => router.push("/weight-history")}
            style={{ minHeight: 44, justifyContent: "center", marginTop: 8 }}
          >
            <Text style={{ color: colors.brand, fontSize: 14, fontWeight: "700" }}>
              Weight history ›
            </Text>
          </TouchableOpacity>
        )}
      </Card>

      <GroupHeading>Units & display</GroupHeading>
      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 12,
          }}
        >
          Weight Unit
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["kg", "lbs"] as WeightUnit[]).map((unit) => (
            <TouchableOpacity
              key={unit}
              onPress={() => handleSetWeightUnit(unit)}
              style={{
                flex: 1,
                backgroundColor: weightUnit === unit ? colors.brand : colors.transparent,
                borderRadius: 10,
                padding: 14,
                alignItems: "center",
                borderWidth: 1,
                borderColor: weightUnit === unit ? colors.brand : colors.border,
              }}
            >
              <Text
                style={{
                  color: weightUnit === unit ? colors.onBrand : colors.textSecondary,
                  fontSize: 15,
                  fontWeight: "700",
                }}
              >
                {unit.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 12,
          }}
        >
          Appearance
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(
            [
              { label: "Phone", value: "system" },
              { label: "Light", value: "light" },
              { label: "Dark", value: "dark" },
            ] as { label: string; value: Appearance }[]
          ).map((option) => (
            <TouchableOpacity
              key={option.value}
              onPress={() => void useAppStore.getState().setAppearance(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={`Appearance: ${option.label}`}
              accessibilityState={{ selected: appearance === option.value }}
              style={{
                flex: 1,
                backgroundColor: appearance === option.value ? colors.brand : colors.transparent,
                borderRadius: 10,
                padding: 14,
                alignItems: "center",
                borderWidth: 1,
                borderColor: appearance === option.value ? colors.brand : colors.border,
              }}
            >
              <Text
                style={{
                  color: appearance === option.value ? colors.onBrand : colors.textSecondary,
                  fontSize: 15,
                  fontWeight: "700",
                }}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 12,
          }}
        >
          Time Format
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(
            [
              { label: "Phone", value: "auto" },
              { label: "12H", value: "12h" },
              { label: "24H", value: "24h" },
            ] as { label: string; value: TimeFormat }[]
          ).map((option) => (
            <TouchableOpacity
              key={option.value}
              onPress={() => void useAppStore.getState().setTimeFormat(option.value)}
              style={{
                flex: 1,
                backgroundColor: timeFormat === option.value ? colors.brand : colors.transparent,
                borderRadius: 10,
                padding: 14,
                alignItems: "center",
                borderWidth: 1,
                borderColor: timeFormat === option.value ? colors.brand : colors.border,
              }}
            >
              <Text
                style={{
                  color: timeFormat === option.value ? colors.onBrand : colors.textSecondary,
                  fontSize: 15,
                  fontWeight: "700",
                }}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {timeFormat === "auto" ? (
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>
            {`Following your phone: ${uses24HourClock() ? "24-hour" : "12-hour"}`}
          </Text>
        ) : null}
      </View>

      <GroupHeading>Reminders</GroupHeading>
      {/* Metrics Reminder */}
      <Card
        style={{
          padding: spacing.lg,
        }}
      >
        <SectionLabel style={{ marginBottom: 10 }}>Metrics Reminder</SectionLabel>
        <TouchableOpacity
          onPress={() => updateReminder({ ...reminder, enabled: !reminder.enabled }, true)}
          disabled={saving}
          accessibilityRole="switch"
          accessibilityLabel="Metrics reminder"
          accessibilityState={{ checked: reminder.enabled, disabled: saving }}
          style={{
            backgroundColor: colors.transparent,
            borderRadius: 10,
            padding: 14,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            borderWidth: 1,
            borderColor: reminder.enabled ? colors.brand : colors.border,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: "600" }}>
            {reminder.enabled ? "Reminder on" : "Reminder off"}
          </Text>
          <View
            style={{
              width: 44,
              height: 26,
              borderRadius: 13,
              backgroundColor: reminder.enabled ? colors.brand : colors.borderStrong,
              justifyContent: "center",
              paddingHorizontal: 4,
            }}
          >
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: colors.text,
                alignSelf: reminder.enabled ? "flex-end" : "flex-start",
              }}
            />
          </View>
        </TouchableOpacity>

        {reminder.enabled && (
          <>
            <Text
              style={{
                color: colors.textMuted,
                fontSize: 12,
                marginTop: 12,
                marginBottom: 6,
              }}
            >
              FREQUENCY
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["daily", "weekly"] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  onPress={() => updateReminder({ ...reminder, frequency: f }, false)}
                  disabled={saving}
                  style={{
                    flex: 1,
                    backgroundColor: reminder.frequency === f ? colors.brand : colors.transparent,
                    borderRadius: 10,
                    padding: 12,
                    alignItems: "center",
                    borderWidth: 1,
                    borderColor: reminder.frequency === f ? colors.brand : colors.border,
                  }}
                >
                  <Text
                    style={{
                      color: reminder.frequency === f ? colors.onBrand : colors.textSecondary,
                      fontSize: 14,
                      fontWeight: "600",
                    }}
                  >
                    {f === "daily" ? "Daily" : "Weekly"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {reminder.frequency === "weekly" && (
              <>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 12,
                    marginTop: 12,
                    marginBottom: 6,
                  }}
                >
                  DAY
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {WEEKDAYS.map((label, i) => (
                    <TouchableOpacity
                      key={label}
                      onPress={() => updateReminder({ ...reminder, weekday: i + 1 }, false)}
                      disabled={saving}
                      style={{
                        flex: 1,
                        backgroundColor:
                          reminder.weekday === i + 1 ? colors.brand : colors.transparent,
                        borderRadius: 8,
                        paddingVertical: 8,
                        minHeight: 44,
                        justifyContent: "center",
                        alignItems: "center",
                        borderWidth: 1,
                        borderColor: reminder.weekday === i + 1 ? colors.brand : colors.border,
                      }}
                    >
                      <Text
                        style={{
                          color: reminder.weekday === i + 1 ? colors.onBrand : colors.textSecondary,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <Text
              style={{
                color: colors.textMuted,
                fontSize: 12,
                marginTop: 12,
                marginBottom: 6,
              }}
            >
              TIME
            </Text>
            <TimeWheelPicker
              hour={reminder.hour}
              minute={reminder.minute}
              onChange={(hour, minute) => updateReminder({ ...reminder, hour, minute }, false)}
            />
          </>
        )}
      </Card>

      {/* Habit Reminders */}
      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 12,
          }}
        >
          Habit reminders
        </Text>

        {(["training", "mealLog"] as const).map((key, i) => {
          const hr = habitReminders[key];
          return (
            <View
              key={key}
              style={{
                marginBottom: i === 0 ? 14 : 0,
                paddingBottom: i === 0 ? 14 : 0,
                borderBottomWidth: i === 0 ? 1 : 0,
                borderBottomColor: colors.border,
              }}
            >
              <TouchableOpacity
                onPress={() => updateHabit(key, { ...hr, enabled: !hr.enabled }, true)}
                disabled={saving}
                accessibilityRole="switch"
                accessibilityLabel={
                  key === "training" ? "Training day reminder" : "Evening meal log"
                }
                accessibilityState={{ checked: hr.enabled, disabled: saving }}
                style={{
                  backgroundColor: colors.transparent,
                  borderRadius: 10,
                  padding: 14,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor: hr.enabled ? colors.brand : colors.border,
                }}
              >
                <Text
                  style={{
                    color: colors.text,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                >
                  {key === "training" ? "Training day reminder" : "Evening meal log"}
                </Text>
                <View
                  style={{
                    width: 44,
                    height: 26,
                    borderRadius: 13,
                    backgroundColor: hr.enabled ? colors.brand : colors.borderStrong,
                    justifyContent: "center",
                    paddingHorizontal: 4,
                  }}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: colors.text,
                      alignSelf: hr.enabled ? "flex-end" : "flex-start",
                    }}
                  />
                </View>
              </TouchableOpacity>

              {hr.enabled && (
                <>
                  <Text
                    style={{
                      color: colors.textMuted,
                      fontSize: 12,
                      marginTop: 12,
                      marginBottom: 6,
                    }}
                  >
                    {key === "training"
                      ? "FIRES ON YOUR SCHEDULE DAYS, OR DAILY IF NO SCHEDULE"
                      : "TIME"}
                  </Text>
                  <TimeWheelPicker
                    hour={hr.hour}
                    minute={hr.minute}
                    onChange={(hour, minute) => updateHabit(key, { ...hr, hour, minute }, false)}
                  />
                </>
              )}
            </View>
          );
        })}
      </View>

      <GroupHeading>Sync & backup</GroupHeading>
      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 4,
          }}
        >
          Local Sync
        </Text>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          Sync directly with Fitnexx apps using the same token on your Wi-Fi.
        </Text>
        <TouchableOpacity
          onPress={() => setShowSync(true)}
          style={{
            backgroundColor: colors.transparent,
            borderRadius: 10,
            padding: 14,
            borderWidth: 1,
            borderColor: colors.brand,
            alignItems: "center",
          }}
        >
          <Text style={{ color: colors.brand, fontSize: 15, fontWeight: "700" }}>
            Pair or sync apps
          </Text>
        </TouchableOpacity>
      </View>

      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 12,
          }}
        >
          Backup
        </Text>
        {Platform.OS !== "web" && (
          <TouchableOpacity
            onPress={handleExport}
            style={{
              backgroundColor: colors.transparent,
              borderRadius: 10,
              padding: 14,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <Text style={{ color: colors.brand, fontSize: 15, fontWeight: "600" }}>
              Export Encrypted Backup
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={handleImport}
          style={{
            backgroundColor: colors.transparent,
            borderRadius: 10,
            padding: 14,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <Text style={{ color: colors.brand, fontSize: 15, fontWeight: "600" }}>Import Data</Text>
        </TouchableOpacity>
      </View>

      <GroupHeading>Account & Pro</GroupHeading>
      <AISettingsCard />
      <ProCard />
      <UsageHistory />

      <GroupHeading>Privacy & support</GroupHeading>
      <Card>
        <SectionLabel style={{ marginBottom: 4 }}>Privacy</SectionLabel>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 8,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: "600" }}>
            Error reporting
          </Text>
          <Switch
            accessibilityLabel="Error reporting"
            value={errorReporting}
            onValueChange={toggleErrorReporting}
          />
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
          Share anonymous crash and error details so we can fix bugs. Off by default. No usage
          tracking, no ads.
        </Text>
      </Card>

      <BugReportCard />

      <View
        style={{
          backgroundColor: colors.transparent,
          borderRadius: radii.xl,
          padding: 16,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      >
        <Text
          style={{
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: 0.5,
            marginBottom: 8,
          }}
        >
          About
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Image
            source={require("../../assets/branding/logo.png")}
            style={{ width: 42, height: 42 }}
            resizeMode="contain"
          />
          <Text style={{ fontSize: 18, fontWeight: "800", letterSpacing: -0.5 }}>
            <Text style={{ color: colors.text }}>Fit</Text>
            <Text style={{ color: colors.brand }}>nexx</Text>
          </Text>
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 8 }}>
          Privacy-first gym performance tracker.
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
          Fitness data stays local. AI sends only the context you choose to your selected provider.
        </Text>
      </View>

      <AppButton
        variant="danger"
        onPress={clearAllData}
        style={{ backgroundColor: colors.transparent, borderColor: colors.danger }}
      >
        <Text style={{ color: colors.danger, fontSize: 15, fontWeight: "700" }}>
          Clear All Data
        </Text>
      </AppButton>

      {/* Body metrics modal */}
      <Modal
        visible={showMetrics}
        animationType="slide"
        transparent
        onRequestClose={() => setShowMetrics(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.overlay,
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: colors.surfaceRaised,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 20,
              paddingBottom: insets.bottom + 20,
              gap: 12,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 20, fontWeight: "800" }}>
              Body Metrics
            </Text>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  Weight ({isLbs ? "lbs" : "kg"})
                </Text>
                <AppTextInput
                  keyboardType="numeric"
                  placeholder={isLbs ? "154" : "70"}
                  value={mWeight}
                  onChangeText={setMWeight}
                  style={{
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 16,
                    textAlign: "center",
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  Height (cm)
                </Text>
                <AppTextInput
                  keyboardType="numeric"
                  placeholder="175"
                  value={mHeight}
                  onChangeText={setMHeight}
                  style={{
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 16,
                    textAlign: "center",
                  }}
                />
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  Body Fat %
                </Text>
                <AppTextInput
                  keyboardType="numeric"
                  placeholder="optional"
                  value={mBodyFat}
                  onChangeText={setMBodyFat}
                  style={{
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 16,
                    textAlign: "center",
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  Age
                </Text>
                <AppTextInput
                  keyboardType="numeric"
                  placeholder="25"
                  value={mAge}
                  onChangeText={setMAge}
                  style={{
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 16,
                    textAlign: "center",
                  }}
                />
              </View>
            </View>

            <View>
              <Text
                style={{
                  color: colors.textMuted,
                  fontSize: 12,
                  marginBottom: 6,
                }}
              >
                Sex
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["male", "female"] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => setMSex(s)}
                    style={{
                      flex: 1,
                      backgroundColor: mSex === s ? colors.brand : colors.transparent,
                      borderRadius: 10,
                      padding: 12,
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor: mSex === s ? colors.brand : colors.border,
                    }}
                  >
                    <Text
                      style={{
                        color: mSex === s ? colors.onBrand : colors.textSecondary,
                        fontSize: 14,
                        fontWeight: "600",
                      }}
                    >
                      {s === "male" ? "Male" : "Female"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View>
              <Text
                style={{
                  color: colors.textMuted,
                  fontSize: 12,
                  marginBottom: 6,
                }}
              >
                Activity Level
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {ACTIVITY_LEVELS.map((l) => (
                  <TouchableOpacity
                    key={l.key}
                    onPress={() => setMActivity(l.key)}
                    style={{
                      backgroundColor: mActivity === l.key ? colors.brand : colors.transparent,
                      borderRadius: 8,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      minHeight: 44,
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: mActivity === l.key ? colors.brand : colors.border,
                    }}
                  >
                    <Text
                      style={{
                        color: mActivity === l.key ? colors.onBrand : colors.textSecondary,
                        fontSize: 12,
                        fontWeight: "600",
                      }}
                    >
                      {l.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View>
              <Text
                style={{
                  color: colors.textMuted,
                  fontSize: 12,
                  marginBottom: 4,
                }}
              >
                Target Weight ({isLbs ? "lbs" : "kg"})
              </Text>
              <AppTextInput
                keyboardType="numeric"
                placeholder="optional"
                value={mTarget}
                onChangeText={setMTarget}
                style={{
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 16,
                }}
              />
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <AppButton
                onPress={() => setShowMetrics(false)}
                disabled={saving}
                variant="secondary"
                style={{
                  flex: 1,
                }}
              >
                Cancel
              </AppButton>
              <AppButton
                onPress={saveBodyMetricsEntry}
                disabled={saving}
                style={{
                  flex: 2,
                }}
              >
                Save
              </AppButton>
            </View>
          </View>
        </View>
      </Modal>
      <PassphraseModal
        visible={passphraseMode !== null}
        mode={passphraseMode ?? "unlock"}
        busy={backupBusy}
        onSubmit={handlePassphraseSubmit}
        onCancel={() => {
          setPassphraseMode(null);
          setPendingRestore(null);
        }}
      />
      <RecoveryKeyModal
        visible={recoveryKey !== null}
        recoveryKey={recoveryKey ?? ""}
        onClose={() => {
          setRecoveryKey(null);
          void runExport();
        }}
      />
      <SyncSheet visible={showSync} onClose={() => setShowSync(false)} />
    </ScrollView>
  );
}
