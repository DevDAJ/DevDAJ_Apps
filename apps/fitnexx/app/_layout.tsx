// Must load first: in dev demo mode it namespaces AsyncStorage before anything reads it.
import "../lib/demo";
import * as Notifications from "expo-notifications";
import { router, Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, useColorScheme } from "react-native";
import { TamaguiProvider } from "tamagui";
import { AuthProvider } from "../components/auth/AuthProvider";
import { ProProvider } from "../components/auth/ProProvider";
import { FoodAnalysisDrainer } from "../components/food/FoodAnalysisDrainer";
import { DialogHost } from "../components/shared/Dialog";
import { ErrorScreen } from "../components/shared/ErrorScreen";
import { ToastProvider } from "../components/shared/Toast";
import { useAppStore } from "../lib/store";
import { autoSyncIfPaired } from "../lib/sync";
import { initTelemetry } from "../lib/telemetry";
import { applyColorScheme, colors, type ColorScheme } from "../lib/theme";
import { applyMuscleColors } from "../constants/muscles";
import config from "../tamagui.config";

export default function RootLayout() {
  const loadAll = useAppStore((s) => s.loadAll);
  const refreshCurrentGym = useAppStore((s) => s.refreshCurrentGym);
  const appearance = useAppStore((s) => s.appearance);
  const systemScheme = useColorScheme();
  const scheme: ColorScheme =
    appearance === "system" ? (systemScheme === "light" ? "light" : "dark") : appearance;
  // Swaps the shared palette before any child renders; the keyed Stack below then remounts so
  // every screen reads the new colours.
  applyColorScheme(scheme);
  applyMuscleColors(scheme);

  useEffect(() => {
    void initTelemetry();
  }, []);

  // Tapping a notification that carries a url (the active workout, rest over) opens that screen.
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = lastResponse?.notification.request.content.data?.url;
    if (typeof url !== "string") return;
    router.navigate(url);
    void Notifications.clearLastNotificationResponseAsync();
  }, [lastResponse]);

  useEffect(() => {
    loadAll().then(() => {
      void refreshCurrentGym();
      void autoSyncIfPaired().catch(() => undefined);
    });
  }, [loadAll, refreshCurrentGym]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshCurrentGym();
        void autoSyncIfPaired().catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [refreshCurrentGym]);

  return (
    <TamaguiProvider config={config} defaultTheme="dark">
      <AuthProvider>
        <ProProvider>
          <ToastProvider>
            <FoodAnalysisDrainer />
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            <Stack
              key={`stack-${scheme}`}
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
              }}
            />
            <DialogHost key={`dialog-${scheme}`} />
          </ToastProvider>
        </ProProvider>
      </AuthProvider>
    </TamaguiProvider>
  );
}

/** Last-resort crash screen for unhandled render errors, with a bug report action. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorScreen error={error} retry={retry} />;
}
