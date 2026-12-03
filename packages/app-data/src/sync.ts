import { decodeBase64Url, encodeBase64Url, isBase64Url } from "./base64";
import { decodeHlc } from "./changelog";
import { parseWrappedKey, type KeyManager, type WrappedKey } from "./keys";
import type { Writer } from "./writer";

/** One connection carrying whole text messages in order (the transport does the framing). */
export interface SyncChannel {
  send(message: string): Promise<void>;
  receive(): Promise<string>; // rejects on close or timeout
}

/** The parts of @devdaj/crypto used here. generateDataKey doubles as the 32-byte random source. */
export interface SyncCrypto {
  generateDataKey(): Uint8Array;
  sealBatch(key: Uint8Array, plaintext: Uint8Array, context: string): Uint8Array;
  openBatch(key: Uint8Array, sealed: Uint8Array, context: string): Uint8Array;
}

/** Settings an app syncs outside the change log; both sides merge and keep the result. */
export interface SyncExtra {
  get(): Promise<unknown>;
  /** Merges remote into local, stores the result and returns it. Must validate `remote`. */
  merge(remote: unknown): Promise<unknown>;
}

export interface PeerInfo {
  device: string;
  host: string;
  port: number;
}

type SyncErrorCode =
  | "protocol"
  | "wrong_app"
  | "wrong_secret"
  | "wrong_key"
  | "locked"
  | "version"
  | "busy";

/** A sync or pairing failure with a stable code. */
export class SyncError extends Error {
  constructor(
    readonly code: SyncErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SyncError";
  }
}

export const SYNC_PROTOCOL_VERSION = 2;

const ERROR_MESSAGES: Record<SyncErrorCode, string> = {
  protocol: "The other device sent an invalid sync message.",
  wrong_app: "The other device is syncing a different app.",
  wrong_secret: "The pairing secret is wrong or expired.",
  wrong_key: "The other device uses a different encryption key.",
  locked: "The data key is locked.",
  version: "The other device runs a different sync protocol version.",
  busy: "The other device is busy.",
};

const PAIR_CONTEXT = "devdaj-lan-pair-v1";
const SYNC_CONTEXT = "devdaj-lan-v1";
const DEVICE = /^[A-Za-z0-9_]{1,64}$/;
const SECRET_BYTES = 32;
const SESSION_BYTES = 16;
const MAX_HOST_LENGTH = 255;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Creates the one-time pairing secret carried in a QR code. */
export function createPairingSecret(crypto: SyncCrypto): string {
  return encodeBase64Url(crypto.generateDataKey());
}

function protocolError(): SyncError {
  return new SyncError("protocol", ERROR_MESSAGES.protocol);
}

function wrongKey(): SyncError {
  return new SyncError("wrong_key", ERROR_MESSAGES.wrong_key);
}

function wrongSecret(): SyncError {
  return new SyncError("wrong_secret", ERROR_MESSAGES.wrong_secret);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(target: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

function isSyncErrorCode(value: string): value is SyncErrorCode {
  return hasOwn(ERROR_MESSAGES, value);
}

function pairingKey(secret: string): Uint8Array {
  const key = isBase64Url(secret) ? decodeBase64Url(secret) : null;
  if (!key || key.length !== SECRET_BYTES) throw wrongSecret();
  return key;
}

function pairContext(app: string, step: "hello" | "keys"): string {
  return `${PAIR_CONTEXT}:${app}:${step}`;
}

function syncContext(app: string, session: string, step: "hello" | "r2i" | "i2r"): string {
  return `${SYNC_CONTEXT}:${app}:${session}:${step}`;
}

function sealJson(crypto: SyncCrypto, key: Uint8Array, value: unknown, context: string): string {
  return encodeBase64Url(crypto.sealBatch(key, encoder.encode(JSON.stringify(value)), context));
}

function openJson(
  crypto: SyncCrypto,
  key: Uint8Array,
  box: unknown,
  context: string,
  failure: () => SyncError,
): unknown {
  if (typeof box !== "string" || box.length === 0 || !isBase64Url(box)) throw protocolError();
  const sealed = decodeBase64Url(box);
  if (!sealed || sealed.length === 0) throw protocolError();
  let plaintext: Uint8Array;
  try {
    plaintext = crypto.openBatch(key, sealed, context);
  } catch {
    throw failure();
  }
  try {
    return JSON.parse(decoder.decode(plaintext));
  } catch {
    throw protocolError();
  }
}

function envelope(text: string, app: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw protocolError();
  }
  if (!isObject(value) || typeof value.t !== "string") throw protocolError();
  if (typeof value.v !== "number") throw protocolError();
  if (value.v !== SYNC_PROTOCOL_VERSION) {
    throw new SyncError("version", ERROR_MESSAGES.version);
  }
  if (typeof value.app !== "string") throw protocolError();
  if (value.app !== app) throw new SyncError("wrong_app", ERROR_MESSAGES.wrong_app);
  return value;
}

function remoteError(message: Record<string, unknown>): SyncError {
  const code = message.code;
  if (typeof code !== "string" || !isSyncErrorCode(code)) return protocolError();
  return new SyncError(code, ERROR_MESSAGES[code]);
}

function parseDevice(value: unknown): string {
  if (typeof value !== "string" || !DEVICE.test(value)) throw protocolError();
  return value;
}

function parsePeer(value: unknown): PeerInfo {
  if (!isObject(value)) throw protocolError();
  const device = parseDevice(value.device);
  if (
    typeof value.host !== "string" ||
    value.host.length === 0 ||
    value.host.length > MAX_HOST_LENGTH
  ) {
    throw protocolError();
  }
  if (
    typeof value.port !== "number" ||
    !Number.isInteger(value.port) ||
    value.port < 1 ||
    value.port > 65535
  ) {
    throw protocolError();
  }
  return { device, host: value.host, port: value.port };
}

function parseSession(value: unknown): string {
  if (typeof value !== "string" || !isBase64Url(value)) throw protocolError();
  const bytes = decodeBase64Url(value);
  if (!bytes || bytes.length !== SESSION_BYTES) throw protocolError();
  return value;
}

function parseVector(value: unknown): Record<string, string> {
  if (!isObject(value)) throw protocolError();
  const vector: Record<string, string> = {};
  for (const [device, hlc] of Object.entries(value)) {
    if (!DEVICE.test(device) || typeof hlc !== "string") throw protocolError();
    let decoded;
    try {
      decoded = decodeHlc(hlc);
    } catch {
      throw protocolError();
    }
    if (decoded.device !== device) throw protocolError();
    Object.defineProperty(vector, device, {
      value: hlc,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return vector;
}

async function sendError(channel: SyncChannel, app: string, error: SyncError): Promise<void> {
  await channel.send(
    JSON.stringify({
      t: "error",
      v: SYNC_PROTOCOL_VERSION,
      app,
      code: error.code,
      message: ERROR_MESSAGES[error.code],
    }),
  );
}

function selfInfo(ctx: SyncContext): PeerInfo {
  return { device: ctx.self.device, host: ctx.self.host, port: ctx.self.port };
}

export interface SyncContext {
  app: string;
  writer: Writer;
  keys: KeyManager;
  crypto: SyncCrypto;
  extra?: SyncExtra;
  self: PeerInfo; // this device's writer.device, host and listening port
}

/** Initiator side of pairing; returns the responder's device id. */
export async function pairWithPeer(
  ctx: SyncContext,
  channel: SyncChannel,
  secret: string,
): Promise<{ device: string }> {
  const { app, crypto, keys } = ctx;
  const key = pairingKey(secret);

  await channel.send(
    JSON.stringify({
      t: "pair",
      v: SYNC_PROTOCOL_VERSION,
      app,
      box: sealJson(crypto, key, selfInfo(ctx), pairContext(app, "hello")),
    }),
  );

  const reply = envelope(await channel.receive(), app);
  if (reply.t === "error") throw remoteError(reply);
  if (reply.t !== "keys") throw protocolError();

  const payload = openJson(crypto, key, reply.box, pairContext(app, "keys"), wrongSecret);
  if (!isObject(payload) || !isObject(payload.keys)) throw protocolError();
  const device = parseDevice(payload.device);
  let passphrase: WrappedKey;
  let recovery: WrappedKey;
  try {
    passphrase = parseWrappedKey(payload.keys.passphrase);
    recovery = parseWrappedKey(payload.keys.recovery);
  } catch {
    throw protocolError();
  }
  if (passphrase.kind !== "passphrase" || recovery.kind !== "recovery") throw protocolError();

  if ((await keys.status()) === "none") {
    await keys.importWrappedKeys({ passphrase, recovery });
  }
  return { device };
}

/** Initiator side of a sync; returns how many new ops were imported locally. */
export async function syncWithPeer(
  ctx: SyncContext,
  channel: SyncChannel,
): Promise<{ imported: number; peer: string }> {
  const { app, crypto, keys, writer } = ctx;
  const dataKey = await keys.getDataKey();
  if (!dataKey) throw new SyncError("locked", ERROR_MESSAGES.locked);

  const session = encodeBase64Url(crypto.generateDataKey().slice(0, SESSION_BYTES));
  const localVector = await writer.versionVector();
  await channel.send(
    JSON.stringify({
      t: "hello",
      v: SYNC_PROTOCOL_VERSION,
      app,
      session,
      box: sealJson(
        crypto,
        dataKey,
        { ...selfInfo(ctx), vector: localVector },
        syncContext(app, session, "hello"),
      ),
    }),
  );

  const reply = envelope(await channel.receive(), app);
  if (reply.t === "error") throw remoteError(reply);
  if (reply.t !== "ops") throw protocolError();

  const remote = openJson(crypto, dataKey, reply.box, syncContext(app, session, "r2i"), wrongKey);
  if (!isObject(remote) || !Array.isArray(remote.ops)) throw protocolError();
  const remoteVector = parseVector(remote.vector);
  const peer = parseDevice(remote.device);

  const imported = await writer.importOps(remote.ops);
  let mergedExtra: unknown;
  if (ctx.extra && hasOwn(remote, "extra")) mergedExtra = await ctx.extra.merge(remote.extra);

  const outbound: Record<string, unknown> = { ops: await writer.opsAfter(remoteVector) };
  if (mergedExtra !== undefined) outbound.extra = mergedExtra;

  await channel.send(
    JSON.stringify({
      t: "ops",
      v: SYNC_PROTOCOL_VERSION,
      app,
      box: sealJson(crypto, dataKey, outbound, syncContext(app, session, "i2r")),
    }),
  );

  const done = envelope(await channel.receive(), app);
  if (done.t === "error") throw remoteError(done);
  if (done.t !== "done") throw protocolError();

  return { imported, peer };
}

/** Responder: handles one incoming connection, either a pairing or a sync. */
export async function handleIncoming(
  ctx: SyncContext,
  channel: SyncChannel,
  options: {
    /** Returns and clears the current pairing secret, or null when not pairing. */
    takePairingSecret(): string | null;
    onPeer?(peer: PeerInfo): Promise<void> | void;
  },
): Promise<{ kind: "pair" | "sync"; imported: number; peer: PeerInfo }> {
  try {
    const message = envelope(await channel.receive(), ctx.app);
    if (message.t === "error") throw remoteError(message);
    if (message.t === "pair") return await respondPair(ctx, channel, message, options);
    if (message.t === "hello") return await respondSync(ctx, channel, message);
    throw protocolError();
  } catch (error) {
    const syncError = error instanceof SyncError ? error : protocolError();
    await sendError(channel, ctx.app, syncError).catch(() => {});
    throw error;
  }
}

async function respondPair(
  ctx: SyncContext,
  channel: SyncChannel,
  message: Record<string, unknown>,
  options: {
    takePairingSecret(): string | null;
    onPeer?(peer: PeerInfo): Promise<void> | void;
  },
): Promise<{ kind: "pair"; imported: number; peer: PeerInfo }> {
  const { app, crypto, keys } = ctx;
  const secret = options.takePairingSecret();
  if (secret === null) throw wrongSecret();
  const key = pairingKey(secret);

  const hello = openJson(crypto, key, message.box, pairContext(app, "hello"), wrongSecret);
  const peer = parsePeer(hello);

  const wrapped = await keys.exportWrappedKeys();
  if (!wrapped) throw new SyncError("locked", ERROR_MESSAGES.locked);
  await options.onPeer?.(peer);

  await channel.send(
    JSON.stringify({
      t: "keys",
      v: SYNC_PROTOCOL_VERSION,
      app,
      box: sealJson(
        crypto,
        key,
        { device: ctx.self.device, keys: wrapped },
        pairContext(app, "keys"),
      ),
    }),
  );
  return { kind: "pair", imported: 0, peer };
}

async function respondSync(
  ctx: SyncContext,
  channel: SyncChannel,
  message: Record<string, unknown>,
): Promise<{ kind: "sync"; imported: number; peer: PeerInfo }> {
  const { app, crypto, keys, writer } = ctx;
  const dataKey = await keys.getDataKey();
  if (!dataKey) throw new SyncError("locked", ERROR_MESSAGES.locked);

  const session = parseSession(message.session);
  const hello = openJson(
    crypto,
    dataKey,
    message.box,
    syncContext(app, session, "hello"),
    wrongKey,
  );
  if (!isObject(hello)) throw protocolError();
  const peer = parsePeer(hello);
  const initiatorVector = parseVector(hello.vector);

  // shortcut: one sealed message carries every missing op, fine for months of personal data; page it when logs grow past ~10 MB.
  const payload: Record<string, unknown> = {
    device: ctx.self.device,
    vector: await writer.versionVector(),
    ops: await writer.opsAfter(initiatorVector),
  };
  if (ctx.extra) {
    const extra = await ctx.extra.get();
    if (extra !== undefined) payload.extra = extra;
  }

  await channel.send(
    JSON.stringify({
      t: "ops",
      v: SYNC_PROTOCOL_VERSION,
      app,
      box: sealJson(crypto, dataKey, payload, syncContext(app, session, "r2i")),
    }),
  );

  const reply = envelope(await channel.receive(), app);
  if (reply.t === "error") throw remoteError(reply);
  if (reply.t !== "ops") throw protocolError();

  const incoming = openJson(crypto, dataKey, reply.box, syncContext(app, session, "i2r"), wrongKey);
  if (!isObject(incoming) || !Array.isArray(incoming.ops)) throw protocolError();
  const imported = await writer.importOps(incoming.ops);
  if (ctx.extra && hasOwn(incoming, "extra")) await ctx.extra.merge(incoming.extra);

  await channel.send(JSON.stringify({ t: "done", v: SYNC_PROTOCOL_VERSION, app }));
  return { kind: "sync", imported, peer };
}
