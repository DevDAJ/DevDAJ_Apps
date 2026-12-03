import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createPairingSecret,
  handleIncoming,
  pairWithPeer,
  SYNC_PROTOCOL_VERSION,
  SyncError,
  syncWithPeer as runSync,
  type SyncChannel,
  type SyncContext,
  type SyncExtra,
} from "@devdaj/app-data/sync";
import * as Network from "expo-network";
import TcpSocket from "react-native-tcp-socket";
import { KEYS } from "./backupSchema";
import { clearCache } from "./computationCache";
import { getBackupContext, rebuildPublicSummaries } from "./database";
import { getKeyManager, getSyncCrypto } from "./encryption";
import { storage } from "./storage";
import { useAppStore } from "./store";
import {
  buildPairingCode,
  EXTRA_SYNC_KEYS,
  type ExtraSyncData,
  mergeSyncExtra,
  parsePairingCode,
  parseSyncExtra,
  parseSyncPeer,
  SYNC_PORT,
  type SyncPeer,
} from "./syncProtocol";

export interface SyncStatus {
  phase: "stopped" | "listening" | "syncing" | "error";
  message: string;
  lastSyncedAt: string | null;
  /** The QR code currently offered for pairing; cleared once any device tries it. */
  pairingCode: string | null;
}

const APP = "fitnexx";
// shortcut: one sealed message carries every missing op; page the session before logs pass ~30 MB.
const MAX_MESSAGE_LENGTH = 32 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
const PAIRING_TTL_MS = 5 * 60_000;

type Server = ReturnType<typeof TcpSocket.createServer>;
type Socket = ReturnType<typeof TcpSocket.createConnection>;
let server: Server | null = null;
let startingServer: Promise<void> | null = null;
let syncing = false;
let pairing: { secret: string; expiresAt: number } | null = null;
let status: SyncStatus = {
  phase: "stopped",
  message: "Sync is off",
  lastSyncedAt: null,
  pairingCode: null,
};
const statusListeners = new Set<() => void>();

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeSyncStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/** The paired device, or null. Version 1 pairings are cleared: they cannot talk to version 2. */
export async function getSyncPeer(): Promise<SyncPeer | null> {
  const raw = await AsyncStorage.getItem(KEYS.SYNC_PEER);
  if (!raw) return null;
  let peer: SyncPeer | null = null;
  try {
    peer = parseSyncPeer(JSON.parse(raw));
  } catch {
    // Corrupt pairing state is cleared below.
  }
  if (!peer) await AsyncStorage.multiRemove([KEYS.SYNC_PEER, KEYS.SYNC_TOKEN]);
  return peer;
}

async function savePeer(peer: SyncPeer): Promise<void> {
  await AsyncStorage.setItem(KEYS.SYNC_PEER, JSON.stringify({ v: 2, ...peer }));
}

export async function forgetSyncPeer(): Promise<void> {
  await AsyncStorage.multiRemove([KEYS.SYNC_PEER, KEYS.SYNC_TOKEN]);
}

/** Starts listening and returns a one-time QR code; needs the data key unlocked here. */
export async function createPairingCode(): Promise<string> {
  const keys = await getKeyManager();
  if ((await keys.status()) !== "unlocked") {
    throw new SyncError("locked", "Unlock with your passphrase first.");
  }
  await startSyncServer();
  const [host, crypto] = await Promise.all([getLocalIpAddress(), getSyncCrypto()]);
  const secret = createPairingSecret(crypto);
  const code = buildPairingCode({ host, port: SYNC_PORT, secret });
  pairing = { secret, expiresAt: Date.now() + PAIRING_TTL_MS };
  status = { ...status, pairingCode: code };
  notify();
  return code;
}

function takePairingSecret(): string | null {
  const current = pairing;
  pairing = null;
  status = { ...status, pairingCode: null };
  notify();
  return current && current.expiresAt > Date.now() ? current.secret : null;
}

export async function startSyncServer(): Promise<void> {
  if (server?.listening) return;
  if (startingServer) return startingServer;

  startingServer = new Promise<void>((resolve, reject) => {
    let settled = false;
    const nextServer = TcpSocket.createServer((socket) => {
      void handleSocket(socket);
    });
    server = nextServer;
    nextServer.on("error", (error) => {
      updateStatus("error", error.message);
      if (!settled) {
        settled = true;
        server = null;
        reject(error);
      }
    });
    nextServer.listen({ port: SYNC_PORT, host: "0.0.0.0", reuseAddress: true }, () => {
      settled = true;
      updateStatus("listening", "Ready on this network");
      resolve();
    });
  }).finally(() => {
    startingServer = null;
  });
  return startingServer;
}

/**
 * Pairs with the device that shows `raw` as a QR code. A device without the key receives the
 * passphrase-wrapped key and returns "needs_unlock"; otherwise it syncs straight away.
 */
export async function pairWithCode(raw: string): Promise<"synced" | "needs_unlock"> {
  const code = parsePairingCode(raw);
  const keyStatus = await withSyncLock(`Pairing with ${code.host}`, async () => {
    const ctx = await createContext();
    const channel = await connect(code);
    try {
      const { device } = await pairWithPeer(ctx, channel, code.secret);
      await savePeer({ device, host: code.host, port: code.port });
    } finally {
      channel.close();
    }
    return ctx.keys.status();
  });
  if (keyStatus !== "unlocked") {
    updateStatus("listening", "Paired. Enter your passphrase to sync.");
    return "needs_unlock";
  }
  await syncWithPeer();
  return "synced";
}

/** Syncs with the paired device and returns how many changes arrived. */
export async function syncWithPeer(peer: SyncPeer | null = null): Promise<number> {
  const target = peer ?? (await getSyncPeer());
  if (!target) throw new Error("Scan another Fitnexx app first.");
  return withSyncLock(`Connecting to ${target.host}`, async () => {
    await startSyncServer();
    const ctx = await createContext();
    const channel = await connect(target);
    try {
      const { imported, peer: device } = await runSync(ctx, channel);
      await savePeer({ ...target, device });
      await refreshAfterSync();
      updateStatus("listening", "Sync complete", new Date().toISOString());
      return imported;
    } finally {
      channel.close();
    }
  });
}

export async function autoSyncIfPaired(): Promise<void> {
  if (syncing) return;
  const peer = await getSyncPeer();
  if (!peer) return;
  if ((await (await getKeyManager()).status()) !== "unlocked") return;
  try {
    await syncWithPeer(peer);
  } catch (error) {
    if (!(error instanceof SyncError) || error.code !== "busy") throw error;
    // Both phones opened the app at once; back off and try once more.
    await new Promise((resolve) => setTimeout(resolve, 250 + Math.random() * 500));
    if (!syncing) await syncWithPeer(peer);
  }
}

/** Turns sync failures into text a person can act on. */
export function syncErrorMessage(error: unknown): string {
  if (error instanceof SyncError) {
    switch (error.code) {
      case "wrong_key":
        return "The other device uses a different passphrase. Pair again from a device you trust.";
      case "wrong_secret":
        return "That sync code was already used or has expired. Show a new code and scan again.";
      case "locked":
        return "One of the devices is locked. Enter your passphrase on it, then sync again.";
      case "version":
      case "protocol":
        return "Update Fitnexx on both devices, then pair again.";
      case "busy":
        return "The other device is busy. Try again in a moment.";
      case "wrong_app":
        return "That is not a Fitnexx sync code.";
    }
  }
  return error instanceof Error && error.message ? error.message : "Sync failed.";
}

async function withSyncLock<T>(message: string, task: () => Promise<T>): Promise<T> {
  if (syncing) throw new SyncError("busy", "A sync is already in progress.");
  syncing = true;
  updateStatus("syncing", message);
  try {
    return await task();
  } catch (error) {
    updateStatus("error", syncErrorMessage(error));
    throw error;
  } finally {
    syncing = false;
  }
}

async function handleSocket(socket: Socket): Promise<void> {
  const channel = socketChannel(socket);
  if (syncing) {
    await channel
      .send(JSON.stringify({ t: "error", v: SYNC_PROTOCOL_VERSION, app: APP, code: "busy" }))
      .catch(() => undefined);
    channel.close();
    return;
  }
  syncing = true;
  updateStatus("syncing", "Syncing with another device");
  try {
    const ctx = await createContext();
    const result = await handleIncoming(ctx, channel, {
      takePairingSecret,
      onPeer: savePeer,
    });
    if (result.kind === "pair") {
      updateStatus("listening", "Paired. Waiting for the other device to sync.");
    } else {
      await savePeer(result.peer);
      await refreshAfterSync();
      updateStatus("listening", "Sync complete", new Date().toISOString());
    }
  } catch (error) {
    updateStatus("error", syncErrorMessage(error));
  } finally {
    syncing = false;
    channel.close();
  }
}

async function createContext(): Promise<SyncContext> {
  const [{ writer }, keys, crypto, host] = await Promise.all([
    getBackupContext(),
    getKeyManager(),
    getSyncCrypto(),
    getLocalIpAddress(),
  ]);
  return {
    app: APP,
    writer,
    keys,
    crypto,
    extra: extraSync,
    self: { device: writer.device, host, port: SYNC_PORT },
  };
}

/** Templates, schedule, meal templates and gyms are not in the change log yet. */
const extraSync: SyncExtra = {
  get: readExtra,
  async merge(remote) {
    const merged = mergeSyncExtra(await readExtra(), parseSyncExtra(remote));
    await AsyncStorage.multiSet(EXTRA_SYNC_KEYS.map((key) => [key, JSON.stringify(merged[key])]));
    return merged;
  },
};

async function readExtra(): Promise<ExtraSyncData> {
  const values = Object.fromEntries(await AsyncStorage.multiGet([...EXTRA_SYNC_KEYS]));
  const json = (key: string, fallback: unknown): unknown => {
    const raw = values[key];
    return raw == null ? fallback : (JSON.parse(raw) as unknown);
  };
  return {
    [KEYS.TEMPLATES]: json(KEYS.TEMPLATES, []),
    [KEYS.SCHEDULE]: json(KEYS.SCHEDULE, null),
    [KEYS.MEAL_TEMPLATES]: json(KEYS.MEAL_TEMPLATES, []),
    [KEYS.GYMS]: json(KEYS.GYMS, []),
    [KEYS.SYNC_TOMBSTONES]: await storage.getSyncTombstones(),
  };
}

async function refreshAfterSync(): Promise<void> {
  await rebuildPublicSummaries();
  clearCache();
  await useAppStore.getState().loadAll();
}

function connect(peer: { host: string; port: number }): Promise<SyncChannel & { close(): void }> {
  return new Promise((resolve, reject) => {
    const socket = TcpSocket.createConnection(
      { host: peer.host, port: peer.port, connectTimeout: TIMEOUT_MS, interface: "wifi" },
      () => {
        socket.off("error", reject);
        resolve(socketChannel(socket));
      },
    );
    socket.once("error", reject);
  });
}

/** Newline-framed text messages over one socket. */
function socketChannel(socket: Socket): SyncChannel & { close(): void } {
  let buffer = "";
  let failure: Error | null = null;
  const lines: string[] = [];
  const waiters: { resolve(line: string): void; reject(error: Error): void }[] = [];

  const fail = (error: Error) => {
    failure ??= error;
    for (const waiter of waiters.splice(0)) waiter.reject(failure);
  };

  socket.setEncoding("utf8");
  socket.setTimeout(TIMEOUT_MS, () => {
    fail(new Error("Sync timed out."));
    socket.destroy();
  });
  socket.on("error", fail);
  socket.on("close", () => fail(new Error("The other device closed the connection.")));
  socket.on("data", (chunk) => {
    buffer += chunk.toString();
    if (buffer.length > MAX_MESSAGE_LENGTH) {
      fail(new Error("Sync payload is too large."));
      socket.destroy();
      return;
    }
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    for (const line of parts) {
      if (!line) continue;
      const waiter = waiters.shift();
      if (waiter) waiter.resolve(line);
      else lines.push(line);
    }
  });

  return {
    send: (message) =>
      new Promise<void>((resolve, reject) => {
        if (failure) {
          reject(failure);
          return;
        }
        socket.write(`${message}\n`, "utf8", (error) => (error ? reject(error) : resolve()));
      }),
    receive: () => {
      const line = lines.shift();
      if (line !== undefined) return Promise.resolve(line);
      if (failure) return Promise.reject(failure);
      return new Promise<string>((resolve, reject) => waiters.push({ resolve, reject }));
    },
    // end() flushes what was written, unlike destroy().
    close: () => socket.end(),
  };
}

function notify(): void {
  for (const listener of statusListeners) listener();
}

function updateStatus(
  phase: SyncStatus["phase"],
  message: string,
  lastSyncedAt = status.lastSyncedAt,
): void {
  status = { ...status, phase, message, lastSyncedAt };
  notify();
}

async function getLocalIpAddress(): Promise<string> {
  const host = await Network.getIpAddressAsync();
  if (host === "0.0.0.0") {
    throw new Error("Connect this device to Wi-Fi before syncing.");
  }
  return host;
}
