import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BackupError,
  createBackup,
  restoreBackup,
  type BackupUnlock,
} from "@devdaj/app-data/backup";
import { CryptoError } from "@devdaj/crypto";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { EXTRA_KEYS, KEYS, parseBackupExtra, parseImport } from "./backupSchema";
import { clearCache } from "./computationCache";
import { getBackupContext, rebuildPublicSummaries } from "./database";
import { getBackupCrypto, getKeyManager } from "./encryption";
import { storage } from "./storage";
import { useAppStore } from "./store";
import { createEmptySyncTombstones } from "./syncProtocol";

const APP = "fitnexx";

export async function keyStatus() {
  return (await getKeyManager()).status();
}

/** Creates the data key from a new passphrase and returns the one-time recovery key. */
export async function setupEncryption(passphrase: string): Promise<string> {
  const { recoveryKey } = await (await getKeyManager()).setup(passphrase);
  return recoveryKey;
}

export async function unlockEncryption(passphrase: string): Promise<void> {
  await (await getKeyManager()).unlockWithPassphrase(passphrase);
}

/** Writes and shares one encrypted backup of the change log plus private settings. */
export async function exportEncryptedBackup(): Promise<void> {
  const keys = await getKeyManager();
  if ((await keys.status()) !== "unlocked") throw new Error("Enter your backup passphrase first.");
  const { writer } = await getBackupContext();
  const crypto = await getBackupCrypto();
  const stored = await AsyncStorage.multiGet([...EXTRA_KEYS]);
  const extra = Object.fromEntries(stored.filter(([, value]) => value !== null)) as Record<
    string,
    string
  >;
  const text = await createBackup({ app: APP, writer, keys, crypto, extra });
  const day = new Date().toISOString().slice(0, 10);
  const uri = `${FileSystem.cacheDirectory}fitnexx-backup-${day}.devdaj.json`;
  await FileSystem.writeAsStringAsync(uri, text);
  await Sharing.shareAsync(uri, { mimeType: "application/json" });
}

/** Lets the user pick a backup file and says whether it is encrypted or an old plain export. */
export async function pickBackupFile(): Promise<{
  kind: "encrypted" | "legacy";
  text: string;
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "application/json",
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const [asset] = result.assets;
  const text = await FileSystem.readAsStringAsync(asset.uri);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  const format =
    typeof parsed === "object" && parsed !== null
      ? (parsed as { format?: unknown }).format
      : undefined;
  return { kind: format === "devdaj-backup" ? "encrypted" : "legacy", text };
}

/** Replaces all local data from an old plain JSON backup. */
export async function importLegacyBackup(text: string): Promise<void> {
  const data = parseImport(text);
  await storage.replaceKeyedData({
    ...data,
    [KEYS.SYNC_TOMBSTONES]: createEmptySyncTombstones(),
  });
  clearCache();
  await useAppStore.getState().loadAll();
}

/** Merges an encrypted backup into this device and applies its sealed settings. */
export async function restoreEncryptedBackup(text: string, unlock?: BackupUnlock): Promise<number> {
  const { writer } = await getBackupContext();
  const result = await restoreBackup({
    app: APP,
    text,
    writer,
    keys: await getKeyManager(),
    crypto: await getBackupCrypto(),
    unlock,
  });
  if (result.extra !== undefined) await AsyncStorage.multiSet(parseBackupExtra(result.extra));
  await rebuildPublicSummaries();
  clearCache();
  await useAppStore.getState().loadAll();
  return result.imported;
}

/** Turns encryption and backup failures into text a person can act on. */
export function backupErrorMessage(error: unknown): string {
  if (error instanceof BackupError) {
    if (error.code === "wrong_key") {
      return "This backup was made with a different passphrase, or the file is damaged.";
    }
    if (error.code === "wrong_app") return "This backup is not from Fitnexx.";
    if (error.code === "invalid_file") return "This is not a Fitnexx backup file.";
    return "Enter your backup passphrase first.";
  }
  if (error instanceof CryptoError && error.code === "wrong_secret") {
    return "Wrong passphrase or recovery key.";
  }
  return error instanceof Error && error.message ? error.message : "Something went wrong.";
}
