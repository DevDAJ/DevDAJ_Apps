import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View, type AlertButton } from "react-native";
import { colors, fontSizes, radii, spacing } from "../../lib/theme";
import { AppButton } from "./ui";

interface DialogRequest {
  title: string;
  message?: string;
  buttons: AlertButton[];
}

let queue: DialogRequest[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/**
 * Styled replacement for `Alert.alert`, same arguments. Shown by the one <DialogHost /> in the
 * root layout; calls made while a dialog is open wait their turn.
 */
export function showDialog(title: string, message?: string, buttons?: AlertButton[]): void {
  queue = [...queue, { title, message, buttons: buttons?.length ? buttons : [{ text: "OK" }] }];
  emit();
}

/** The button the dialog treats as its main action: the last one that isn't Cancel. */
export function mainButtonIndex(buttons: AlertButton[]): number {
  for (let i = buttons.length - 1; i >= 0; i--) if (buttons[i].style !== "cancel") return i;
  return buttons.length - 1;
}

export function DialogHost() {
  const [current, setCurrent] = useState<DialogRequest | undefined>(queue[0]);

  useEffect(() => {
    const listener = () => setCurrent(queue[0]);
    listeners.add(listener);
    listener();
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const close = (button?: AlertButton) => {
    queue = queue.slice(1);
    emit();
    button?.onPress?.();
  };

  const buttons = current?.buttons ?? [];
  const main = mainButtonIndex(buttons);
  const cancel = buttons.find((b) => b.style === "cancel");
  // Stack three or more choices so long labels never squeeze.
  const stacked = buttons.length > 2;

  return (
    <Modal
      visible={!!current}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Android back: behave like Cancel when there is one, else like the only button.
      onRequestClose={() => close(cancel ?? (buttons.length === 1 ? buttons[0] : undefined))}
    >
      <Pressable
        accessibilityLabel="Close dialog"
        onPress={() => cancel && close(cancel)}
        style={{
          flex: 1,
          backgroundColor: colors.overlay,
          justifyContent: "center",
          padding: spacing.xl,
        }}
      >
        {current && (
          <Pressable
            accessibilityViewIsModal
            accessibilityRole="alert"
            style={{
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: radii.xl,
              padding: spacing.xl,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: "800" }}
            >
              {current.title}
            </Text>
            {current.message ? (
              <Text
                style={{
                  color: colors.textSecondary,
                  fontSize: fontSizes.md,
                  lineHeight: 22,
                  marginTop: spacing.sm,
                }}
              >
                {current.message}
              </Text>
            ) : null}
            <View
              style={{
                // Row keeps Alert order (Cancel left, main right); a stack puts the main on top.
                flexDirection: stacked ? "column-reverse" : "row",
                gap: spacing.sm,
                marginTop: spacing.xl,
              }}
            >
              {buttons.map((button, i) => (
                <AppButton
                  key={`${button.text}-${i}`}
                  variant={
                    i !== main
                      ? button.style === "cancel"
                        ? "ghost"
                        : "secondary"
                      : button.style === "destructive"
                        ? "danger"
                        : "primary"
                  }
                  onPress={() => close(button)}
                  style={stacked ? undefined : { flex: 1 }}
                >
                  {button.text ?? "OK"}
                </AppButton>
              ))}
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}
