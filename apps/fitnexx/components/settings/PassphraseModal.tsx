import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing } from "../../lib/theme";
import { AppButton, AppTextInput } from "../shared/ui";

export type PassphraseMode = "create" | "unlock" | "restore";

export interface PassphraseValue {
  passphrase?: string;
  recoveryKey?: string;
}

const TITLES: Record<PassphraseMode, string> = {
  create: "Protect your backups",
  unlock: "Unlock backups",
  restore: "Restore backup",
};

const INTROS: Record<PassphraseMode, string> = {
  create:
    "Choose a passphrase for your encrypted backups. There is no reset: without this passphrase or the recovery key shown next, the backup cannot be opened.",
  unlock: "Enter your backup passphrase to unlock the data key on this device.",
  restore: "Enter the passphrase that protects this backup.",
};

/** Passphrase and recovery-key sheet for setting up, unlocking and restoring backups. */
export function PassphraseModal({
  visible,
  mode,
  busy,
  onSubmit,
  onCancel,
  intro,
}: {
  visible: boolean;
  mode: PassphraseMode;
  /** Replaces the default explanation, for flows other than backups. */
  intro?: string;
  busy: boolean;
  onSubmit: (value: PassphraseValue) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [useRecoveryKey, setUseRecoveryKey] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPassphrase("");
    setConfirm("");
    setUseRecoveryKey(false);
  }, [visible, mode]);

  const isCreate = mode === "create";
  const isRecovery = mode === "restore" && useRecoveryKey;
  const value = passphrase.trim();
  const canSubmit = isCreate ? value.length >= 8 && passphrase === confirm : value.length > 0;

  const submit = () => {
    if (!canSubmit || busy) return;
    onSubmit(isRecovery ? { recoveryKey: value } : { passphrase });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" }}>
        <View
          style={{
            backgroundColor: colors.surfaceRaised,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: insets.bottom + 20,
            gap: spacing.md,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: "800" }}>
            {TITLES[mode]}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20 }}>
            {intro ?? INTROS[mode]}
          </Text>
          <AppTextInput
            placeholder={isRecovery ? "Recovery key" : "Passphrase"}
            value={passphrase}
            onChangeText={setPassphrase}
            secureTextEntry={!isRecovery}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
          />
          {isCreate && (
            <AppTextInput
              placeholder="Confirm passphrase"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
            />
          )}
          {mode === "restore" && (
            <TouchableOpacity
              onPress={() => {
                setUseRecoveryKey((current) => !current);
                setPassphrase("");
              }}
            >
              <Text style={{ color: colors.brand, fontSize: 14, fontWeight: "600" }}>
                {useRecoveryKey ? "Use passphrase instead" : "Use recovery key instead"}
              </Text>
            </TouchableOpacity>
          )}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <AppButton variant="secondary" onPress={onCancel} disabled={busy} style={{ flex: 1 }}>
              Cancel
            </AppButton>
            <AppButton onPress={submit} disabled={!canSubmit || busy} style={{ flex: 2 }}>
              {busy ? <ActivityIndicator color={colors.onBrand} /> : "Continue"}
            </AppButton>
          </View>
        </View>
      </View>
    </Modal>
  );
}
