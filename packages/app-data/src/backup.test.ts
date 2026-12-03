import { DatabaseSync } from "node:sqlite";
import sodium from "libsodium-wrappers-sumo";
import { createCrypto } from "@devdaj/crypto";
import { describe, expect, test } from "vite-plus/test";
import {
  BackupError,
  createBackup,
  restoreBackup,
  type BackupCrypto,
  type BackupFile,
} from "./backup";
import { createKeyManager, type KeyCrypto, type KeyManager, type SecretStore } from "./keys";
import type { SqlValue } from "./shared";
import { openWriter, type Writer, type WriterDb } from "./writer";

await sodium.ready;

const APP = "fitnexx";
const KEYS = { items: "id", others: "id" };
const PASSPHRASE = "correct horse battery";
const OTHER_PASSPHRASE = "another good phrase";
const LOW_KDF = { opsLimit: 1, memLimit: 8 * 1024 * 1024 } as const;

const cryptoLib = createCrypto(sodium);
const keyCrypto: KeyCrypto = {
  generateDataKey: () => cryptoLib.generateDataKey(),
  wrapWithPassphrase: (key, passphrase) => cryptoLib.wrapWithPassphrase(key, passphrase, LOW_KDF),
  unwrapWithPassphrase: (wrapped, passphrase) =>
    cryptoLib.unwrapWithPassphrase(wrapped, passphrase),
  generateRecoveryKey: () => cryptoLib.generateRecoveryKey(),
  wrapWithRecoveryKey: (key, recoveryKey) => cryptoLib.wrapWithRecoveryKey(key, recoveryKey),
  unwrapWithRecoveryKey: (wrapped, recoveryKey) =>
    cryptoLib.unwrapWithRecoveryKey(wrapped, recoveryKey),
};
const backupCrypto: BackupCrypto = {
  sealBatch: (dataKey, plaintext, context) => cryptoLib.sealBatch(dataKey, plaintext, context),
  openBatch: (dataKey, sealed, context) => cryptoLib.openBatch(dataKey, sealed, context),
};

class MemoryDb implements WriterDb {
  private inTransaction = false;

  constructor(readonly raw: DatabaseSync) {}

  async execAsync(sql: string): Promise<void> {
    this.raw.exec(sql);
  }

  async runAsync(sql: string, params: SqlValue[]): Promise<{ changes: number }> {
    const result = this.raw.prepare(sql).run(...params);
    return { changes: Number(result.changes) };
  }

  async getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null> {
    return (this.raw.prepare(sql).get(...params) as T | undefined) ?? null;
  }

  async getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]> {
    return this.raw.prepare(sql).all(...params) as T[];
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    if (this.inTransaction) throw new Error("Transaction already open");
    this.inTransaction = true;
    this.raw.exec("BEGIN");
    try {
      await task();
      this.raw.exec("COMMIT");
    } catch (error) {
      this.raw.exec("ROLLBACK");
      throw error;
    } finally {
      this.inTransaction = false;
    }
  }
}

interface Device {
  db: MemoryDb;
  keys: KeyManager;
  writer: Writer;
  secrets: SecretStore;
}

interface OpenOptions {
  deviceId?: string;
  siblings?: string[];
  now?: () => number;
}

function registry() {
  const dbs = new Map<string, MemoryDb>();
  const readSibling = async (app: string, sql: string): Promise<Record<string, SqlValue>[]> => {
    const db = dbs.get(app);
    if (!db) throw new Error(`${app} isn't installed`);
    return db.getAllAsync<Record<string, SqlValue>>(sql, []);
  };

  async function open(name: string, options: OpenOptions = {}): Promise<Device> {
    const raw = new DatabaseSync(":memory:");
    raw.exec("CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', qty REAL);");
    raw.exec("CREATE TABLE others (id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '');");
    const db = new MemoryDb(raw);
    dbs.set(name, db);
    const values = new Map<string, string>();
    const secrets: SecretStore = {
      async get(secret) {
        return values.get(secret) ?? null;
      },
      async set(secret, value) {
        values.set(secret, value);
      },
      async delete(secret) {
        values.delete(secret);
      },
    };
    const keys = createKeyManager({
      crypto: keyCrypto,
      secrets,
      ownDb: db,
      siblings: options.siblings ?? [],
      readSibling,
    });
    const writer = await openWriter(db, {
      app: APP,
      keys: KEYS,
      newDeviceId: () => options.deviceId ?? name,
      now: options.now ?? (() => 1000),
    });
    return { db, keys, writer, secrets };
  }

  return { open };
}

async function rows(db: WriterDb, table: string): Promise<Record<string, SqlValue>[]> {
  return db.getAllAsync<Record<string, SqlValue>>(`SELECT * FROM "${table}" ORDER BY id`, []);
}

async function errorCode(run: Promise<unknown>): Promise<string | undefined> {
  try {
    await run;
    return undefined;
  } catch (error) {
    if (error instanceof BackupError) return error.code;
    throw error;
  }
}

async function backupOf(device: Device, batchSize?: number, extra?: unknown): Promise<string> {
  return createBackup({
    app: APP,
    writer: device.writer,
    keys: device.keys,
    crypto: backupCrypto,
    batchSize,
    extra,
  });
}

describe("createBackup and restoreBackup", () => {
  test("round trips rows and keys into a fresh device", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    const key = await a.keys.getDataKey();
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one", qty: 1 } }]);
    await a.writer.write("others", [{ kind: "set", row: "o1", fields: { name: "other" } }]);
    const text = await backupOf(a);

    const b = await open("b");
    expect(await b.keys.status()).toBe("none");
    const result = await restoreBackup({
      app: APP,
      text,
      writer: b.writer,
      keys: b.keys,
      crypto: backupCrypto,
      unlock: { passphrase: PASSPHRASE },
    });

    expect(result).toEqual({ imported: 2 });
    expect(await rows(b.db, "items")).toEqual([{ id: "i1", name: "one", qty: 1 }]);
    expect(await rows(b.db, "others")).toEqual([{ id: "o1", name: "other" }]);
    expect(await b.keys.getDataKey()).toEqual(key);
  });

  test("restores with the recovery key", async () => {
    const { open } = registry();
    const a = await open("a");
    const { recoveryKey } = await a.keys.setup(PASSPHRASE);
    const key = await a.keys.getDataKey();
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const text = await backupOf(a);

    const b = await open("b");
    expect(
      await restoreBackup({
        app: APP,
        text,
        writer: b.writer,
        keys: b.keys,
        crypto: backupCrypto,
        unlock: { recoveryKey },
      }),
    ).toEqual({ imported: 1 });

    expect(await rows(b.db, "items")).toEqual([{ id: "i1", name: "one", qty: null }]);
    expect(await b.keys.getDataKey()).toEqual(key);
  });

  test("merges into an unlocked device that already has its own rows", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "a1", fields: { name: "A1" } }]);
    const first = await backupOf(a);

    const b = await open("b");
    await b.writer.write("items", [{ kind: "set", row: "b1", fields: { name: "B1" } }]);
    await restoreBackup({
      app: APP,
      text: first,
      writer: b.writer,
      keys: b.keys,
      crypto: backupCrypto,
      unlock: { passphrase: PASSPHRASE },
    });
    expect(await b.keys.status()).toBe("unlocked");
    expect(await rows(b.db, "items")).toEqual([
      { id: "a1", name: "A1", qty: null },
      { id: "b1", name: "B1", qty: null },
    ]);

    await a.writer.write("items", [{ kind: "set", row: "a2", fields: { name: "A2" } }]);
    const second = await backupOf(a);
    expect(
      await restoreBackup({
        app: APP,
        text: second,
        writer: b.writer,
        keys: b.keys,
        crypto: backupCrypto,
      }),
    ).toEqual({ imported: 1 });

    expect(await rows(b.db, "items")).toEqual([
      { id: "a1", name: "A1", qty: null },
      { id: "a2", name: "A2", qty: null },
      { id: "b1", name: "B1", qty: null },
    ]);
  });

  test("a device with a different key reports wrong_key", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const text = await backupOf(a);

    const b = await open("b");
    await b.keys.setup(OTHER_PASSPHRASE);
    expect(
      await errorCode(
        restoreBackup({
          app: APP,
          text,
          writer: b.writer,
          keys: b.keys,
          crypto: backupCrypto,
        }),
      ),
    ).toBe("wrong_key");
    expect(await rows(b.db, "items")).toEqual([]);
  });

  test("rejects a backup for another app", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    const text = await backupOf(a);

    const b = await open("b");
    expect(
      await errorCode(
        restoreBackup({
          app: "pantry",
          text,
          writer: b.writer,
          keys: b.keys,
          crypto: backupCrypto,
          unlock: { passphrase: PASSPHRASE },
        }),
      ),
    ).toBe("wrong_app");
  });

  test("rejects garbage JSON and bad base64", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const text = await backupOf(a);

    const b = await open("b");
    const restore = (body: string) =>
      restoreBackup({
        app: APP,
        text: body,
        writer: b.writer,
        keys: b.keys,
        crypto: backupCrypto,
        unlock: { passphrase: PASSPHRASE },
      });

    expect(await errorCode(restore("not json"))).toBe("invalid_file");

    const file = JSON.parse(text) as BackupFile;
    file.batches[0] = "not base64!";
    expect(await errorCode(restore(JSON.stringify(file)))).toBe("invalid_file");
  });

  test("rejects dropped or reordered batches", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    for (let i = 0; i < 5; i++) {
      await a.writer.write("items", [{ kind: "set", row: `r${i}`, fields: { name: `n${i}` } }]);
    }
    const text = await backupOf(a, 2);
    const file = JSON.parse(text) as BackupFile;
    expect(file.batches).toHaveLength(3);

    const dropped = { ...file, batches: file.batches.slice(0, 2) };
    const reordered = {
      ...file,
      batches: [file.batches[1], file.batches[0], file.batches[2]],
    };

    for (const [index, body] of [
      [0, dropped],
      [1, reordered],
    ] as const) {
      const b = await open(`b${index}`);
      expect(
        await errorCode(
          restoreBackup({
            app: APP,
            text: JSON.stringify(body),
            writer: b.writer,
            keys: b.keys,
            crypto: backupCrypto,
            unlock: { passphrase: PASSPHRASE },
          }),
        ),
      ).toBe("wrong_key");
      expect(await rows(b.db, "items")).toEqual([]);
    }
  });

  test("a locked device without unlock reports locked", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    const text = await backupOf(a);

    const b = await open("b", { siblings: ["a"] });
    expect(await b.keys.status()).toBe("locked");
    expect(
      await errorCode(
        restoreBackup({
          app: APP,
          text,
          writer: b.writer,
          keys: b.keys,
          crypto: backupCrypto,
        }),
      ),
    ).toBe("locked");
  });

  test("batchSize 2 turns 5 operations into 3 batches and restores them all", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    for (let i = 0; i < 5; i++) {
      await a.writer.write("items", [{ kind: "set", row: `r${i}`, fields: { name: `n${i}` } }]);
    }
    const text = await backupOf(a, 2);
    expect((JSON.parse(text) as BackupFile).batches).toHaveLength(3);

    const b = await open("b");
    expect(
      await restoreBackup({
        app: APP,
        text,
        writer: b.writer,
        keys: b.keys,
        crypto: backupCrypto,
        unlock: { passphrase: PASSPHRASE },
      }),
    ).toEqual({ imported: 5 });
    expect(await rows(b.db, "items")).toHaveLength(5);
  });

  test("seals and restores extra settings", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const extra = { templates: "[]", schedule: "null" };
    const text = await backupOf(a, undefined, extra);

    const file = JSON.parse(text) as BackupFile;
    expect(typeof file.extra).toBe("string");
    expect(file.extra?.length).toBeGreaterThan(0);

    const b = await open("b");
    expect(
      await restoreBackup({
        app: APP,
        text,
        writer: b.writer,
        keys: b.keys,
        crypto: backupCrypto,
        unlock: { passphrase: PASSPHRASE },
      }),
    ).toEqual({ imported: 1, extra });
    expect(await rows(b.db, "items")).toEqual([{ id: "i1", name: "one", qty: null }]);
  });

  test("a backup without extra has no extra field and restores without it", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const text = await backupOf(a);
    expect("extra" in (JSON.parse(text) as BackupFile)).toBe(false);

    const b = await open("b");
    const result = await restoreBackup({
      app: APP,
      text,
      writer: b.writer,
      keys: b.keys,
      crypto: backupCrypto,
      unlock: { passphrase: PASSPHRASE },
    });
    expect(result.imported).toBe(1);
    expect(result.extra).toBeUndefined();
  });

  test("a tampered extra string reports wrong_key before importing", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const text = await backupOf(a, undefined, { templates: "[]" });

    const file = JSON.parse(text) as BackupFile;
    const sealed = file.extra as string;
    file.extra = `${sealed[0] === "A" ? "B" : "A"}${sealed.slice(1)}`;

    const b = await open("b");
    expect(
      await errorCode(
        restoreBackup({
          app: APP,
          text: JSON.stringify(file),
          writer: b.writer,
          keys: b.keys,
          crypto: backupCrypto,
          unlock: { passphrase: PASSPHRASE },
        }),
      ),
    ).toBe("wrong_key");
    expect(await rows(b.db, "items")).toEqual([]);
  });

  test("moving extra into batches, or a batch into extra, reports wrong_key", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);
    await a.writer.write("items", [{ kind: "set", row: "i1", fields: { name: "one" } }]);
    const text = await backupOf(a, undefined, { templates: "[]" });
    const file = JSON.parse(text) as BackupFile;
    const sealedExtra = file.extra as string;
    const firstBatch = file.batches[0];
    const movedExtra = { ...file, batches: [...file.batches, sealedExtra] };
    const movedBatch = { ...file, extra: firstBatch };

    for (const [index, body] of [
      [0, movedExtra],
      [1, movedBatch],
    ] as const) {
      const b = await open(`b${index}`);
      expect(
        await errorCode(
          restoreBackup({
            app: APP,
            text: JSON.stringify(body),
            writer: b.writer,
            keys: b.keys,
            crypto: backupCrypto,
            unlock: { passphrase: PASSPHRASE },
          }),
        ),
      ).toBe("wrong_key");
      expect(await rows(b.db, "items")).toEqual([]);
    }
  });
});
