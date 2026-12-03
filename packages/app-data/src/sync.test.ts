import { DatabaseSync } from "node:sqlite";
import sodium from "libsodium-wrappers-sumo";
import { createCrypto } from "@devdaj/crypto";
import { describe, expect, test } from "vite-plus/test";
import { createKeyManager, type KeyCrypto, type KeyManager, type SecretStore } from "./keys";
import type { SqlValue } from "./shared";
import {
  createPairingSecret,
  handleIncoming,
  pairWithPeer,
  syncWithPeer,
  SyncError,
  SYNC_PROTOCOL_VERSION,
  type PeerInfo,
  type SyncChannel,
  type SyncContext,
  type SyncCrypto,
  type SyncExtra,
} from "./sync";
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
const syncCrypto: SyncCrypto = {
  generateDataKey: () => cryptoLib.generateDataKey(),
  sealBatch: (key, plaintext, context) => cryptoLib.sealBatch(key, plaintext, context),
  openBatch: (key, sealed, context) => cryptoLib.openBatch(key, sealed, context),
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

class Queue {
  private readonly messages: string[] = [];
  private readonly waiters: Array<(message: string) => void> = [];

  push(message: string): void {
    const resolve = this.waiters.shift();
    if (resolve) resolve(message);
    else this.messages.push(message);
  }

  async next(): Promise<string> {
    const message = this.messages.shift();
    if (message !== undefined) return message;
    return new Promise((resolve) => this.waiters.push(resolve));
  }
}

class Channel implements SyncChannel {
  constructor(
    private readonly outgoing: Queue,
    private readonly incoming: Queue,
  ) {}

  async send(message: string): Promise<void> {
    this.outgoing.push(message);
  }

  async receive(): Promise<string> {
    return this.incoming.next();
  }
}

function channelPair(): { a: Channel; b: Channel } {
  const aIn = new Queue();
  const bIn = new Queue();
  return { a: new Channel(bIn, aIn), b: new Channel(aIn, bIn) };
}

interface Device {
  db: MemoryDb;
  keys: KeyManager;
  writer: Writer;
  self: PeerInfo;
  ctx: SyncContext;
}

interface OpenOptions {
  deviceId?: string;
  siblings?: string[];
  now?: () => number;
  extra?: SyncExtra;
}

function registry() {
  const dbs = new Map<string, MemoryDb>();
  let nextPort = 41000;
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
    const self: PeerInfo = { device: writer.device, host: "127.0.0.1", port: nextPort++ };
    const ctx: SyncContext = { app: APP, writer, keys, crypto: syncCrypto, self };
    if (options.extra) ctx.extra = options.extra;
    return { db, keys, writer, self, ctx };
  }

  return { open };
}

async function rows(db: WriterDb, table: string): Promise<Record<string, SqlValue>[]> {
  return db.getAllAsync<Record<string, SqlValue>>(`SELECT * FROM "${table}" ORDER BY id`, []);
}

async function shareKey(from: Device, to: Device): Promise<Uint8Array> {
  const wrapped = await from.keys.exportWrappedKeys();
  if (!wrapped) throw new Error("missing wrapped keys");
  await to.keys.importWrappedKeys(wrapped);
  await to.keys.unlockWithPassphrase(PASSPHRASE);
  const key = await from.keys.getDataKey();
  if (!key) throw new Error("missing data key");
  return key;
}

interface Outcome<T> {
  value?: T;
  error?: unknown;
}

function settled<T>(run: Promise<T>): Promise<Outcome<T>> {
  return run.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
}

function valueOf<T>(outcome: Outcome<T>): T {
  if (outcome.error) throw outcome.error;
  return outcome.value as T;
}

function codeOf<T>(outcome: Outcome<T>): string | undefined {
  return outcome.error instanceof SyncError ? outcome.error.code : undefined;
}

async function runPair(
  initiator: Device,
  responder: Device,
  secret: string,
  onPeer?: (peer: PeerInfo) => void,
) {
  const { a, b } = channelPair();
  let pending: string | null = secret;
  const incoming = settled(
    handleIncoming(responder.ctx, b, {
      takePairingSecret: () => {
        const value = pending;
        pending = null;
        return value;
      },
      onPeer,
    }),
  );
  const initiated = await pairWithPeer(initiator.ctx, a, secret);
  return { initiated, handled: valueOf(await incoming) };
}

async function runSync(from: Device, to: Device) {
  const { a, b } = channelPair();
  const incoming = settled(handleIncoming(to.ctx, b, { takePairingSecret: () => null }));
  const initiated = await syncWithPeer(from.ctx, a);
  return { initiated, handled: valueOf(await incoming) };
}

async function rawExchange(responder: Device, message: Record<string, unknown>) {
  const { a, b } = channelPair();
  const incoming = settled(handleIncoming(responder.ctx, b, { takePairingSecret: () => null }));
  await a.send(JSON.stringify(message));
  const reply = JSON.parse(await a.receive()) as Record<string, unknown>;
  return { reply, handled: await incoming };
}

function extraFixture(initial: string[]): {
  extra: SyncExtra;
  merges: unknown[];
  values(): string[];
} {
  let value = [...initial].sort();
  const merges: unknown[] = [];
  const extra: SyncExtra = {
    async get() {
      return [...value];
    },
    async merge(remote) {
      merges.push(remote);
      if (!Array.isArray(remote) || !remote.every((item) => typeof item === "string")) {
        throw new Error("Invalid extra");
      }
      value = [...new Set([...value, ...(remote as string[])])].sort();
      return [...value];
    },
  };
  return { extra, merges, values: () => [...value] };
}

describe("pairing", () => {
  test("shares wrapped keys with a fresh device and consumes the secret", async () => {
    const { open } = registry();
    const a = await open("a");
    const b = await open("b");
    await a.keys.setup(PASSPHRASE);
    const key = await a.keys.getDataKey();
    const secret = createPairingSecret(syncCrypto);
    const peers: PeerInfo[] = [];

    const { initiated, handled } = await runPair(b, a, secret, (peer) => {
      peers.push(peer);
    });

    expect(initiated.device).toBe(a.writer.device);
    expect(handled).toMatchObject({ kind: "pair", imported: 0, peer: b.self });
    expect(peers).toEqual([b.self]);
    expect(await b.keys.status()).toBe("locked");
    expect(await b.keys.getDataKey()).toBeNull();

    await b.keys.unlockWithPassphrase(PASSPHRASE);
    expect(await b.keys.getDataKey()).toEqual(key);

    const second = channelPair();
    const secondIncoming = settled(
      handleIncoming(a.ctx, second.b, { takePairingSecret: () => null }),
    );
    const secondInitiated = settled(pairWithPeer(b.ctx, second.a, secret));
    expect(codeOf(await secondInitiated)).toBe("wrong_secret");
    expect(codeOf(await secondIncoming)).toBe("wrong_secret");
  });

  test("a wrong secret is rejected and consumes the right one", async () => {
    const { open } = registry();
    const a = await open("a");
    const b = await open("b");
    await a.keys.setup(PASSPHRASE);
    const secret = createPairingSecret(syncCrypto);
    const wrong = createPairingSecret(syncCrypto);

    const first = channelPair();
    let pending: string | null = secret;
    const firstIncoming = settled(
      handleIncoming(a.ctx, first.b, {
        takePairingSecret: () => {
          const value = pending;
          pending = null;
          return value;
        },
      }),
    );
    const firstInitiated = settled(pairWithPeer(b.ctx, first.a, wrong));
    expect(codeOf(await firstInitiated)).toBe("wrong_secret");
    expect(codeOf(await firstIncoming)).toBe("wrong_secret");
    expect(await b.keys.status()).toBe("none");

    const second = channelPair();
    const secondIncoming = settled(
      handleIncoming(a.ctx, second.b, { takePairingSecret: () => null }),
    );
    const secondInitiated = settled(pairWithPeer(b.ctx, second.a, secret));
    expect(codeOf(await secondInitiated)).toBe("wrong_secret");
    expect(codeOf(await secondIncoming)).toBe("wrong_secret");
    expect(await b.keys.status()).toBe("none");
  });
});

describe("sync", () => {
  test("syncs both ways, converges edits and imports nothing the second time", async () => {
    const { open } = registry();
    const a = await open("a");
    const b = await open("b");
    await a.keys.setup(PASSPHRASE);
    await shareKey(a, b);

    await a.writer.write("items", [{ kind: "set", row: "a1", fields: { name: "A1", qty: 1 } }]);
    await b.writer.write("items", [{ kind: "set", row: "b1", fields: { name: "B1" } }]);
    await a.writer.write("items", [{ kind: "set", row: "shared", fields: { name: "from_a" } }]);
    await b.writer.write("items", [{ kind: "set", row: "shared", fields: { name: "from_b" } }]);

    const { initiated, handled } = await runSync(a, b);
    expect(initiated).toEqual({ imported: 2, peer: b.writer.device });
    expect(handled).toMatchObject({ kind: "sync", imported: 2, peer: a.self });

    const expected = [
      { id: "a1", name: "A1", qty: 1 },
      { id: "b1", name: "B1", qty: null },
      { id: "shared", name: "from_b", qty: null },
    ];
    expect(await rows(a.db, "items")).toEqual(expected);
    expect(await rows(b.db, "items")).toEqual(expected);
    expect(await a.writer.versionVector()).toEqual(await b.writer.versionVector());

    const second = await runSync(a, b);
    expect(second.initiated.imported).toBe(0);
    expect(second.handled.imported).toBe(0);
  });

  test("propagates deletes and app purges", async () => {
    const { open } = registry();
    const a = await open("a");
    const b = await open("b");
    await a.keys.setup(PASSPHRASE);
    await shareKey(a, b);

    await a.writer.write("items", [
      { kind: "set", row: "a", fields: { name: "A" } },
      { kind: "set", row: "b", fields: { name: "B" } },
    ]);
    await runSync(a, b);
    expect(await rows(b.db, "items")).toEqual([
      { id: "a", name: "A", qty: null },
      { id: "b", name: "B", qty: null },
    ]);

    await a.writer.write("items", [{ kind: "delete", row: "a" }]);
    await runSync(a, b);
    expect(await rows(b.db, "items")).toEqual([{ id: "b", name: "B", qty: null }]);

    await a.writer.write("items", [{ kind: "set", row: "c", fields: { name: "C" } }]);
    await a.writer.write("others", [{ kind: "set", row: "o", fields: { name: "O" } }]);
    await a.writer.purge();
    await runSync(a, b);
    expect(await rows(b.db, "items")).toEqual([]);
    expect(await rows(b.db, "others")).toEqual([]);
  });

  test("merges extra settings from both sides", async () => {
    const { open } = registry();
    const aExtra = extraFixture(["a"]);
    const bExtra = extraFixture(["b"]);
    const a = await open("a", { extra: aExtra.extra });
    const b = await open("b", { extra: bExtra.extra });
    await a.keys.setup(PASSPHRASE);
    await shareKey(a, b);

    const { initiated, handled } = await runSync(a, b);
    expect(initiated.imported).toBe(0);
    expect(handled.imported).toBe(0);
    expect(aExtra.merges).toEqual([["b"]]);
    expect(bExtra.merges).toEqual([["a", "b"]]);
    expect(aExtra.values()).toEqual(["a", "b"]);
    expect(bExtra.values()).toEqual(["a", "b"]);
  });

  test("reports wrong_key when the devices hold different keys", async () => {
    const { open } = registry();
    const a = await open("a");
    const b = await open("b");
    await a.keys.setup(PASSPHRASE);
    await b.keys.setup(OTHER_PASSPHRASE);

    const { a: aChannel, b: bChannel } = channelPair();
    const incoming = settled(handleIncoming(b.ctx, bChannel, { takePairingSecret: () => null }));
    const initiated = settled(syncWithPeer(a.ctx, aChannel));
    expect(codeOf(await initiated)).toBe("wrong_key");
    expect(codeOf(await incoming)).toBe("wrong_key");
  });

  test("reports locked when the responder cannot read its key", async () => {
    const { open } = registry();
    const a = await open("a");
    const b = await open("b");
    await a.keys.setup(PASSPHRASE);
    const wrapped = await a.keys.exportWrappedKeys();
    if (!wrapped) throw new Error("missing wrapped keys");
    await b.keys.importWrappedKeys(wrapped);
    expect(await b.keys.status()).toBe("locked");

    const { a: aChannel, b: bChannel } = channelPair();
    const incoming = settled(handleIncoming(b.ctx, bChannel, { takePairingSecret: () => null }));
    const initiated = settled(syncWithPeer(a.ctx, aChannel));
    expect(codeOf(await initiated)).toBe("locked");
    expect(codeOf(await incoming)).toBe("locked");
  });
});

describe("protocol errors", () => {
  const session = "AAAAAAAAAAAAAAAAAAAAAA";

  test("rejects a malformed sealed box with protocol", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);

    const { reply, handled } = await rawExchange(a, {
      t: "hello",
      v: SYNC_PROTOCOL_VERSION,
      app: APP,
      session,
      box: "not base64!",
    });
    expect(reply).toMatchObject({ t: "error", code: "protocol" });
    expect(codeOf(handled)).toBe("protocol");
  });

  test("rejects another app with wrong_app", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);

    const { reply, handled } = await rawExchange(a, {
      t: "hello",
      v: SYNC_PROTOCOL_VERSION,
      app: "pantry",
      session,
      box: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    });
    expect(reply).toMatchObject({ t: "error", code: "wrong_app" });
    expect(codeOf(handled)).toBe("wrong_app");
  });

  test("rejects another protocol version with version", async () => {
    const { open } = registry();
    const a = await open("a");
    await a.keys.setup(PASSPHRASE);

    const { reply, handled } = await rawExchange(a, {
      t: "hello",
      v: 1,
      app: APP,
      session,
      box: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    });
    expect(reply).toMatchObject({ t: "error", code: "version" });
    expect(codeOf(handled)).toBe("version");
  });
});
