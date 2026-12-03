import { decodeBase64Url, encodeBase64Url } from "./base64";
import type { Operation } from "./changelog";
import { parseWrappedKey, type KeyManager, type WrappedKey } from "./keys";
import type { Writer } from "./writer";

/** The sealing functions an app injects, normally from @devdaj/crypto. */
export interface BackupCrypto {
  sealBatch(dataKey: Uint8Array, plaintext: Uint8Array, context: string): Uint8Array;
  openBatch(dataKey: Uint8Array, sealed: Uint8Array, context: string): Uint8Array;
}

/** An encrypted backup file: wrapped keys plus sealed batches of operations. */
export interface BackupFile {
  format: "devdaj-backup";
  v: 1;
  app: string;
  createdAt: string; // ISO
  keys: { passphrase: WrappedKey; recovery: WrappedKey };
  batches: string[]; // base64url sealed batches, each a JSON array of operations
  extra?: string; // base64url sealed app settings, outside the change log
}

/** How to get the data key when this device cannot already use it. */
export type BackupUnlock = { passphrase: string } | { recoveryKey: string };

/** A backup failure with a stable code: invalid_file, wrong_app, locked or wrong_key. */
export class BackupError extends Error {
  constructor(
    readonly code: "invalid_file" | "wrong_app" | "locked" | "wrong_key",
    message: string,
  ) {
    super(message);
    this.name = "BackupError";
  }
}

const FORMAT = "devdaj-backup";
const BATCH_CONTEXT = "devdaj-backup-v1";
const DEFAULT_BATCH_SIZE = 500;

function invalidFile(): BackupError {
  return new BackupError("invalid_file", "This is not a valid DevDAJ backup file");
}

function contextOf(app: string, createdAt: string, index: number, total: number): string {
  return `${BATCH_CONTEXT}:${app}:${createdAt}:${index}/${total}`;
}

function extraContextOf(app: string, createdAt: string): string {
  return `${BATCH_CONTEXT}:${app}:${createdAt}:extra`;
}

function parseBackupFile(text: string): BackupFile {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw invalidFile();
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalidFile();
  const raw = value as Record<string, unknown>;

  if (raw.format !== FORMAT || raw.v !== 1) throw invalidFile();
  if (typeof raw.app !== "string" || typeof raw.createdAt !== "string") throw invalidFile();
  if (typeof raw.keys !== "object" || raw.keys === null || Array.isArray(raw.keys)) {
    throw invalidFile();
  }
  if (!Array.isArray(raw.batches)) throw invalidFile();

  const keysRaw = raw.keys as Record<string, unknown>;
  let passphrase: WrappedKey;
  let recovery: WrappedKey;
  try {
    passphrase = parseWrappedKey(keysRaw.passphrase);
    recovery = parseWrappedKey(keysRaw.recovery);
  } catch {
    throw invalidFile();
  }
  if (passphrase.kind !== "passphrase" || recovery.kind !== "recovery") throw invalidFile();

  const batches: string[] = [];
  for (const batch of raw.batches) {
    if (typeof batch !== "string" || batch.length === 0 || decodeBase64Url(batch) === null) {
      throw invalidFile();
    }
    batches.push(batch);
  }

  let extra: string | undefined;
  if (raw.extra !== undefined) {
    if (typeof raw.extra !== "string" || raw.extra.length === 0) throw invalidFile();
    if (decodeBase64Url(raw.extra) === null) throw invalidFile();
    extra = raw.extra;
  }

  const file: BackupFile = {
    format: FORMAT,
    v: 1,
    app: raw.app,
    createdAt: raw.createdAt,
    keys: { passphrase, recovery },
    batches,
  };
  if (extra !== undefined) file.extra = extra;
  return file;
}

/** Seals every logged operation into one encrypted backup file. */
export async function createBackup(options: {
  app: string;
  writer: Writer;
  keys: KeyManager;
  crypto: BackupCrypto;
  batchSize?: number; // default 500
  extra?: unknown; // app settings sealed outside the change log
  now?: () => Date;
}): Promise<string> {
  const { app, writer, keys, crypto } = options;
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const now = options.now ?? (() => new Date());

  const dataKey = await keys.getDataKey();
  if (!dataKey) throw new BackupError("locked", "The data key is locked on this device");
  const wrapped = await keys.exportWrappedKeys();
  if (!wrapped) throw new BackupError("locked", "The data key is locked on this device");

  const createdAt = now().toISOString();
  const encoder = new TextEncoder();
  const pages: Operation[][] = [];
  let seq = 0;
  for (;;) {
    const page = await writer.opsSince(seq, batchSize);
    if (page.length === 0) break;
    pages.push(page.map(({ op }) => op));
    seq = page[page.length - 1].seq;
  }

  const total = pages.length;
  const batches = pages.map((ops, index) => {
    const plaintext = encoder.encode(JSON.stringify(ops));
    const sealed = crypto.sealBatch(dataKey, plaintext, contextOf(app, createdAt, index, total));
    return encodeBase64Url(sealed);
  });

  const file: BackupFile = {
    format: FORMAT,
    v: 1,
    app,
    createdAt,
    keys: wrapped,
    batches,
  };
  if (options.extra !== undefined) {
    const plaintext = encoder.encode(JSON.stringify(options.extra));
    file.extra = encodeBase64Url(
      crypto.sealBatch(dataKey, plaintext, extraContextOf(app, createdAt)),
    );
  }
  return JSON.stringify(file);
}

/** Opens an encrypted backup and merges its operations into this device. */
export async function restoreBackup(options: {
  app: string;
  text: string;
  writer: Writer;
  keys: KeyManager;
  crypto: BackupCrypto;
  unlock?: BackupUnlock; // needed unless the key is already unlocked on this device
}): Promise<{ imported: number; extra?: unknown }> {
  const { app, text, writer, keys, crypto } = options;
  const file = parseBackupFile(text);
  if (file.app !== app) {
    throw new BackupError("wrong_app", "This backup belongs to another app");
  }

  const status = await keys.status();
  if (status === "none") await keys.importWrappedKeys(file.keys);
  if (status !== "unlocked") {
    if (!options.unlock) {
      throw new BackupError("locked", "Unlock the data key to restore this backup");
    }
    if ("passphrase" in options.unlock) {
      await keys.unlockWithPassphrase(options.unlock.passphrase);
    } else {
      await keys.unlockWithRecoveryKey(options.unlock.recoveryKey);
    }
  }

  const dataKey = await keys.getDataKey();
  if (!dataKey) throw new BackupError("locked", "The data key is locked on this device");

  const decoder = new TextDecoder();
  const allOps: unknown[] = [];
  for (let index = 0; index < file.batches.length; index++) {
    const sealed = decodeBase64Url(file.batches[index]);
    if (!sealed) throw invalidFile();
    let plaintext: Uint8Array;
    try {
      plaintext = crypto.openBatch(
        dataKey,
        sealed,
        contextOf(file.app, file.createdAt, index, file.batches.length),
      );
    } catch {
      throw new BackupError(
        "wrong_key",
        "This backup cannot be opened with this device's key, or the file is damaged",
      );
    }
    let ops: unknown;
    try {
      ops = JSON.parse(decoder.decode(plaintext));
    } catch {
      throw invalidFile();
    }
    if (!Array.isArray(ops)) throw invalidFile();
    allOps.push(...ops);
  }

  let extra: unknown;
  if (file.extra !== undefined) {
    const sealedExtra = decodeBase64Url(file.extra);
    if (!sealedExtra) throw invalidFile();
    let plaintext: Uint8Array;
    try {
      plaintext = crypto.openBatch(dataKey, sealedExtra, extraContextOf(file.app, file.createdAt));
    } catch {
      throw new BackupError(
        "wrong_key",
        "This backup cannot be opened with this device's key, or the file is damaged",
      );
    }
    try {
      extra = JSON.parse(decoder.decode(plaintext));
    } catch {
      throw invalidFile();
    }
  }

  const imported = await writer.importOps(allOps);
  return extra === undefined ? { imported } : { imported, extra };
}
