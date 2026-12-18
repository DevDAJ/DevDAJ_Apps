import { CameraView, useCameraPermissions } from "expo-camera";
import { type ComponentType, useEffect, useState, useSyncExternalStore } from "react";
import { Modal, Text, TouchableOpacity, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getKeyManager } from "../../lib/encryption";
import { backupErrorMessage, keyStatus, setupEncryption } from "../../lib/export";
import {
  createPairingCode,
  forgetSyncPeer,
  getSyncPeer,
  getSyncStatus,
  pairWithCode,
  startSyncServer,
  subscribeSyncStatus,
  syncErrorMessage,
  syncWithPeer,
} from "../../lib/sync";
import type { SyncPeer } from "../../lib/syncProtocol";
import { colors, spacing } from "../../lib/theme";
import {
  PassphraseModal,
  type PassphraseMode,
  type PassphraseValue,
} from "../settings/PassphraseModal";
import { RecoveryKeyModal } from "../settings/RecoveryKeyModal";
import { AppButton, ScreenTitle, SectionLabel } from "../shared/ui";
import { showDialog } from "../shared/Dialog";

const QRCodeView = QRCode as unknown as ComponentType<{
  value: string;
  size: number;
  quietZone: number;
}>;

type KeyState = "none" | "locked" | "unlocked";

export function SyncSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const status = useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
  const [mode, setMode] = useState<"pair" | "scan">("pair");
  const [keyState, setKeyState] = useState<KeyState | null>(null);
  const [peer, setPeer] = useState<SyncPeer | null>(null);
  const [scanning, setScanning] = useState(false);
  const [codeFailed, setCodeFailed] = useState(false);
  const [passphraseMode, setPassphraseMode] = useState<PassphraseMode | null>(null);
  const [syncAfterUnlock, setSyncAfterUnlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const load = async () => {
      try {
        await startSyncServer();
        const [nextPeer, nextKeyState] = await Promise.all([getSyncPeer(), keyStatus()]);
        if (!active) return;
        setPeer(nextPeer);
        setKeyState(nextKeyState);
        setCodeFailed(false);
      } catch (error) {
        if (active) showDialog("Local sync unavailable", syncErrorMessage(error));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [visible]);

  // A code is single use: offer a fresh one whenever the last was tried or expired.
  useEffect(() => {
    if (!visible || keyState !== "unlocked" || status.pairingCode || codeFailed) return;
    createPairingCode().catch((error: unknown) => {
      setCodeFailed(true);
      showDialog("Could not show a sync code", syncErrorMessage(error));
    });
  }, [visible, keyState, status.pairingCode, codeFailed]);

  const syncNow = async () => {
    try {
      await syncWithPeer();
      setPeer(await getSyncPeer());
    } catch (error) {
      showDialog("Sync failed", syncErrorMessage(error));
    }
  };

  const scanCode = async (data: string) => {
    if (scanning) return;
    setScanning(true);
    try {
      const result = await pairWithCode(data);
      setPeer(await getSyncPeer());
      setKeyState(await keyStatus());
      setMode("pair");
      if (result === "needs_unlock") {
        setSyncAfterUnlock(true);
        setPassphraseMode("restore");
      }
    } catch (error) {
      showDialog("Pairing failed", syncErrorMessage(error));
    } finally {
      setScanning(false);
    }
  };

  const submitPassphrase = async (value: PassphraseValue) => {
    if (!passphraseMode) return;
    setBusy(true);
    try {
      if (passphraseMode === "create" && value.passphrase) {
        setRecoveryKey(await setupEncryption(value.passphrase));
      } else {
        const keys = await getKeyManager();
        if (value.recoveryKey !== undefined) await keys.unlockWithRecoveryKey(value.recoveryKey);
        else await keys.unlockWithPassphrase(value.passphrase ?? "");
      }
      setPassphraseMode(null);
      setKeyState("unlocked");
      setCodeFailed(false);
    } catch (error) {
      showDialog("Could not unlock", backupErrorMessage(error));
      return;
    } finally {
      setBusy(false);
    }
    if (syncAfterUnlock) {
      setSyncAfterUnlock(false);
      await syncNow();
    }
  };

  const confirmForget = () => {
    showDialog("Forget the paired device?", "This app stops syncing until you pair again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Forget",
        style: "destructive",
        onPress: async () => {
          await forgetSyncPeer();
          setPeer(null);
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 16,
        }}
      >
        <View
          style={{
            paddingHorizontal: spacing.lg,
            paddingBottom: 12,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <TouchableOpacity
            onPress={mode === "scan" ? () => setMode("pair") : onClose}
            hitSlop={12}
          >
            <Text style={{ color: colors.textSecondary, fontSize: 15 }}>
              {mode === "scan" ? "Back" : "Close"}
            </Text>
          </TouchableOpacity>
          <ScreenTitle style={{ fontSize: 18 }}>Local Sync</ScreenTitle>
          <View style={{ width: 40 }} />
        </View>

        {mode === "scan" ? (
          cameraPermission?.granted ? (
            <View style={{ flex: 1 }}>
              <CameraView
                style={{ flex: 1 }}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={scanning ? undefined : ({ data }) => void scanCode(data)}
              />
              <Text
                style={{
                  color: colors.text,
                  backgroundColor: colors.shadow,
                  textAlign: "center",
                  padding: 16,
                }}
              >
                Scan the QR shown by another Fitnexx app.
              </Text>
            </View>
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                padding: 24,
              }}
            >
              <Text style={{ color: colors.textSecondary, textAlign: "center" }}>
                Camera access is needed to scan a Fitnexx sync code.
              </Text>
              <AppButton onPress={requestCameraPermission}>Grant access</AppButton>
            </View>
          )
        ) : (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              paddingHorizontal: 20,
              gap: 16,
            }}
          >
            <Text style={{ color: colors.textSecondary, textAlign: "center" }}>
              Both devices need the same Wi-Fi and your backup passphrase. Everything sent between
              them is encrypted.
            </Text>

            {keyState === "unlocked" ? (
              status.pairingCode ? (
                <View
                  style={{
                    backgroundColor: colors.text,
                    padding: 14,
                    borderRadius: 16,
                  }}
                >
                  <QRCodeView value={status.pairingCode} size={220} quietZone={4} />
                </View>
              ) : (
                <View
                  style={{
                    width: 248,
                    height: 248,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.surface,
                    borderRadius: 16,
                  }}
                >
                  <Text style={{ color: colors.textMuted }}>Waiting for Wi-Fi...</Text>
                </View>
              )
            ) : (
              <View style={{ alignItems: "center", gap: 8 }}>
                <SectionLabel>
                  {keyState === "none" ? "Set a passphrase to pair" : "Unlock to show a code"}
                </SectionLabel>
                <Text style={{ color: colors.textSecondary, textAlign: "center" }}>
                  {keyState === "none"
                    ? "Or scan the code on a device that already has one."
                    : "Enter your passphrase to show a sync code on this device."}
                </Text>
                {keyState && (
                  <AppButton
                    onPress={() => setPassphraseMode(keyState === "none" ? "create" : "unlock")}
                  >
                    {keyState === "none" ? "Set passphrase" : "Unlock"}
                  </AppButton>
                )}
              </View>
            )}

            <Text
              style={{
                color: status.phase === "error" ? colors.danger : colors.success,
                fontSize: 13,
              }}
            >
              {status.message}
            </Text>

            {peer && (
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                Paired with {peer.host}:{peer.port}
              </Text>
            )}

            <AppButton
              onPress={() => setMode("scan")}
              disabled={status.phase === "syncing"}
              style={{ width: "100%" }}
            >
              Scan another app
            </AppButton>

            <TouchableOpacity
              onPress={() => void syncNow()}
              disabled={!peer || status.phase === "syncing"}
              style={{
                width: "100%",
                backgroundColor: colors.transparent,
                borderRadius: 12,
                padding: 15,
                alignItems: "center",
                borderWidth: 1,
                borderColor: peer ? colors.brand : colors.border,
                opacity: !peer || status.phase === "syncing" ? 0.5 : 1,
              }}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>Sync now</Text>
            </TouchableOpacity>

            {peer && (
              <TouchableOpacity onPress={confirmForget} hitSlop={14}>
                <Text style={{ color: colors.danger, fontSize: 13 }}>Forget paired device</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
      <PassphraseModal
        visible={passphraseMode !== null}
        mode={passphraseMode ?? "unlock"}
        busy={busy}
        intro={
          passphraseMode === "restore"
            ? "Paired. Enter the passphrase you use on the other device, or its recovery key."
            : undefined
        }
        onSubmit={(value) => void submitPassphrase(value)}
        onCancel={() => {
          setPassphraseMode(null);
          setSyncAfterUnlock(false);
        }}
      />
      <RecoveryKeyModal
        visible={recoveryKey !== null}
        recoveryKey={recoveryKey ?? ""}
        onClose={() => setRecoveryKey(null)}
      />
    </Modal>
  );
}
