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
import { EXTRA_KEYS, KEYS, isValidKeyedValue, parseBackupExtra, parseImport } from "./backupSchema";
import { clearCache } from "./computationCache";
import { getBackupContext, rebuildPublicSummaries, sharedData } from "./database";
import { getBackupCrypto, getKeyManager } from "./encryption";
import { splitKeyedData } from "./sharedData";
import { storage } from "./storage";
import { useAppStore } from "./store";
import { createEmptySyncTombstones, type ExtraSyncData } from "./syncProtocol";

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

function backupSettings(extra: unknown): { sync: ExtraSyncData; rest: [string, string][] } {
  const entries = Object.fromEntries(parseBackupExtra(extra));
  const readArray = (key: string): unknown[] => {
    const raw = entries[key];
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const readSchedule = (): unknown => {
    const raw = entries[KEYS.SCHEDULE];
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  const sync: ExtraSyncData = {
    [KEYS.TEMPLATES]: readArray(KEYS.TEMPLATES),
    [KEYS.SCHEDULE]: readSchedule(),
    [KEYS.MEAL_TEMPLATES]: readArray(KEYS.MEAL_TEMPLATES),
    [KEYS.GYMS]: readArray(KEYS.GYMS),
    [KEYS.SYNC_TOMBSTONES]: createEmptySyncTombstones(),
  };
  const rest = (Object.keys(entries) as (typeof EXTRA_KEYS)[number][])
    .filter(
      (key) =>
        key !== KEYS.TEMPLATES &&
        key !== KEYS.MEAL_TEMPLATES &&
        key !== KEYS.SCHEDULE &&
        key !== KEYS.GYMS,
    )
    .map((key) => [key, entries[key]] as [string, string]);
  return { sync, rest };
}

async function mergeRestSettings(entries: [string, string][]): Promise<void> {
  if (entries.length === 0) return;
  const existing = await AsyncStorage.multiGet(entries.map(([key]) => key));
  const missing = entries.filter(([,], index) => existing[index][1] === null);
  if (missing.length > 0) await AsyncStorage.multiSet(missing);
}

/** Merges an old plain JSON backup into this device. Never wipes existing data. */
export async function importLegacyBackup(text: string): Promise<void> {
  const data = parseImport(text);
  const { shared, rest } = splitKeyedData(data);
  // Merge shared rows into the private log without logging a purge.
  await sharedData.importLegacy(shared);
  const parsedRest = Object.fromEntries(
    rest.map(([key, value]) => [key, JSON.parse(value)] as const),
  );
  const sync: ExtraSyncData = {
    [KEYS.TEMPLATES]: Array.isArray(parsedRest[KEYS.TEMPLATES]) ? parsedRest[KEYS.TEMPLATES] : [],
    [KEYS.SCHEDULE]:
      parsedRest[KEYS.SCHEDULE] && typeof parsedRest[KEYS.SCHEDULE] === "object"
        ? (parsedRest[KEYS.SCHEDULE] as Record<string, unknown>)
        : null,
    [KEYS.MEAL_TEMPLATES]: Array.isArray(parsedRest[KEYS.MEAL_TEMPLATES])
      ? parsedRest[KEYS.MEAL_TEMPLATES]
      : [],
    [KEYS.GYMS]: Array.isArray(parsedRest[KEYS.GYMS]) ? parsedRest[KEYS.GYMS] : [],
    [KEYS.SYNC_TOMBSTONES]: createEmptySyncTombstones(),
  };
  await storage.mergeSyncSettings(sync);
  const keepRest = rest.filter(([key]) => {
    return (
      key !== KEYS.TEMPLATES &&
      key !== KEYS.MEAL_TEMPLATES &&
      key !== KEYS.SCHEDULE &&
      key !== KEYS.GYMS &&
      key !== KEYS.SYNC_TOMBSTONES &&
      isValidKeyedValue(key, parsedRest[key])
    );
  });
  await mergeRestSettings(keepRest);
  await rebuildPublicSummaries();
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
  if (result.extra !== undefined) {
    const { sync, rest } = backupSettings(result.extra);
    await storage.mergeSyncSettings(sync);
    await mergeRestSettings(rest);
  }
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
