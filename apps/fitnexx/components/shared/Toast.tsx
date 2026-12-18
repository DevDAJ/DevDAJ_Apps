import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, Text, TouchableOpacity, View } from "react-native";
import { colors, radii, spacing } from "../../lib/theme";

interface Toast {
  id: number;
  message: string;
  type: "info" | "success" | "pr" | "error";
  action?: ToastAction;
  durationMs: number;
}

export interface ToastAction {
  label: string;
  onPress: () => void;
}

/** How long a toast with an action stays up, so callers can time a deferred commit to it. */
export const ACTION_TOAST_MS = 5000;

interface ToastContextValue {
  showToast: (message: string, type?: Toast["type"], action?: ToastAction) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const toastColors = (): Record<Toast["type"], string> => ({
  info: colors.brand,
  success: colors.success,
  pr: colors.warning,
  error: colors.danger,
});

const TOAST_ICONS: Record<Toast["type"], string> = {
  info: "ℹ️",
  success: "✅",
  pr: "🏆",
  error: "❌",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: Toast["type"] = "info", action?: ToastAction) => {
      const id = counter.current++;
      const durationMs = action ? ACTION_TOAST_MS : 3000;
      setToasts((prev) => [...prev, { id, message, type, action, durationMs }]);
      setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Toast container */}
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          top: 60,
          left: spacing.lg,
          right: spacing.lg,
          zIndex: 9999,
          gap: spacing.sm,
        }}
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -20,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }, toast.durationMs - 400);

    return () => clearTimeout(timer);
  }, [opacity, translateY, toast.durationMs]);

  const bgColor = toastColors()[toast.type];
  const icon = TOAST_ICONS[toast.type];

  return (
    <Animated.View
      pointerEvents={toast.action ? "auto" : "none"}
      style={{
        opacity,
        transform: [{ translateY }],
        backgroundColor: colors.surfaceRaised,
        borderLeftWidth: 1,
        borderWidth: 1,
        borderColor: bgColor,
        borderRadius: radii.md,
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.32,
        shadowRadius: 16,
        elevation: 8,
      }}
    >
      <Text style={{ fontSize: 14 }}>{icon}</Text>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: "500", flex: 1 }}>
        {toast.message}
      </Text>
      {toast.action && (
        <TouchableOpacity
          onPress={() => {
            toast.action?.onPress();
            onDismiss();
          }}
          accessibilityRole="button"
          accessibilityLabel={toast.action.label}
          style={{ minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: 8 }}
        >
          <Text style={{ color: colors.brand, fontSize: 14, fontWeight: "700" }}>
            {toast.action.label}
          </Text>
        </TouchableOpacity>
      )}
    </Animated.View>
  );
}
