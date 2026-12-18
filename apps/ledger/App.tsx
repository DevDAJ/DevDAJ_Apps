import { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import {
  drainCaptured,
  getAllowlist,
  isAccessGranted,
  isSupported,
  openAccessSettings,
  setAllowlist,
  type Capture,
} from "./modules/notification-capture";

const DEFAULT_ALLOWLIST = [
  "com.maybank2u.life",
  "com.cimb.cimbocto",
  "my.com.tngdigital.ewallet",
  "com.grabtaxi.passenger",
  "com.google.android.apps.messaging",
];

function parseAllowlist(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function formatTime(postedAt: number): string {
  return new Date(postedAt).toLocaleString();
}

export default function App() {
  const [granted, setGranted] = useState(false);
  const [allowlistText, setAllowlistText] = useState("");
  const [captures, setCaptures] = useState<Capture[]>([]);

  const syncFromNative = useCallback(() => {
    if (!isSupported) return;
    setGranted(isAccessGranted());
    const current = getAllowlist();
    setAllowlistText((current.length > 0 ? current : DEFAULT_ALLOWLIST).join("\n"));
  }, []);

  const refreshCaptures = useCallback(() => {
    if (!isSupported) return;
    setGranted(isAccessGranted());
    const drained = drainCaptured();
    if (drained.length > 0) {
      setCaptures((prev) => [...drained.reverse(), ...prev]);
    }
  }, []);

  useEffect(() => {
    syncFromNative();
    refreshCaptures();
  }, [refreshCaptures, syncFromNative]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshCaptures();
        setGranted(isAccessGranted());
      }
    });
    return () => sub.remove();
  }, [refreshCaptures]);

  const handleSaveAllowlist = () => {
    const packages = parseAllowlist(allowlistText);
    setAllowlist(packages);
    setAllowlistText(packages.join("\n"));
  };

  const handleRefresh = () => {
    refreshCaptures();
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <ScrollView contentContainerStyle={styles.container}>
          <Text style={styles.title}>Ledger capture spike</Text>

          {!isSupported ? (
            <Text style={styles.body}>Notification capture needs an Android dev build.</Text>
          ) : (
            <>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Notification access</Text>
                <Text style={styles.body}>{granted ? "Access granted" : "Access not granted"}</Text>
                <Pressable
                  accessibilityRole="button"
                  style={styles.button}
                  onPress={openAccessSettings}
                >
                  <Text style={styles.buttonText}>Open notification access settings</Text>
                </Pressable>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Allowlist</Text>
                <Text style={styles.note}>
                  One package name per line. Package names are best guesses; check them on your
                  device.
                </Text>
                <TextInput
                  accessibilityLabel="Allowlist package names"
                  style={styles.input}
                  multiline
                  value={allowlistText}
                  onChangeText={setAllowlistText}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Pressable
                  accessibilityRole="button"
                  style={styles.button}
                  onPress={handleSaveAllowlist}
                >
                  <Text style={styles.buttonText}>Save allowlist</Text>
                </Pressable>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Captured notifications</Text>
                <Pressable accessibilityRole="button" style={styles.button} onPress={handleRefresh}>
                  <Text style={styles.buttonText}>Refresh</Text>
                </Pressable>
                {captures.length === 0 ? (
                  <Text style={styles.note}>No captures yet.</Text>
                ) : (
                  captures.map((item, index) => (
                    <View key={`${item.key}-${item.postedAt}-${index}`} style={styles.card}>
                      <Text style={styles.cardPackage}>{item.packageName}</Text>
                      <Text style={styles.cardTime}>{formatTime(item.postedAt)}</Text>
                      {item.title ? <Text style={styles.cardTitle}>{item.title}</Text> : null}
                      {item.text ? <Text style={styles.cardText}>{item.text}</Text> : null}
                    </View>
                  ))
                )}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#0b0d10",
  },
  container: {
    padding: 20,
    gap: 16,
  },
  title: {
    color: "#f5f7fa",
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 8,
  },
  section: {
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#2a2f36",
  },
  sectionTitle: {
    color: "#f5f7fa",
    fontSize: 16,
    fontWeight: "600",
  },
  body: {
    color: "#d7dde5",
    fontSize: 14,
  },
  note: {
    color: "#9aa4b2",
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    minHeight: 140,
    borderWidth: 1,
    borderColor: "#3a414a",
    borderRadius: 8,
    padding: 12,
    color: "#f5f7fa",
    backgroundColor: "#15181d",
    textAlignVertical: "top",
    fontSize: 13,
  },
  button: {
    alignSelf: "flex-start",
    backgroundColor: "#2d6cdf",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#15181d",
    borderRadius: 8,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: "#2a2f36",
  },
  cardPackage: {
    color: "#8fb3ff",
    fontSize: 12,
    fontWeight: "600",
  },
  cardTime: {
    color: "#9aa4b2",
    fontSize: 12,
  },
  cardTitle: {
    color: "#f5f7fa",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 4,
  },
  cardText: {
    color: "#d7dde5",
    fontSize: 13,
    lineHeight: 18,
  },
});
