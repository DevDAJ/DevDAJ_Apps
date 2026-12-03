import { Modal, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing } from "../../lib/theme";
import { AppButton } from "../shared/ui";

const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

/** Shows the recovery key exactly once, with an explicit "I saved it" confirmation. */
export function RecoveryKeyModal({
  visible,
  recoveryKey,
  onClose,
}: {
  visible: boolean;
  recoveryKey: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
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
            Save your recovery key
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20 }}>
            This is shown once. It is the only way back in if you forget your passphrase, so store
            it somewhere safe and separate from the phone.
          </Text>
          <Text
            selectable
            style={{
              color: colors.text,
              fontFamily: MONO,
              fontSize: 18,
              lineHeight: 26,
              letterSpacing: 0.5,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 10,
              padding: 14,
            }}
          >
            {recoveryKey}
          </Text>
          <AppButton onPress={onClose}>I have saved it</AppButton>
        </View>
      </View>
    </Modal>
  );
}
