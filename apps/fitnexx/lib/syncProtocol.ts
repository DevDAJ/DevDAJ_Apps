import { KEYS } from "./backupSchema";

// Version 2 is encrypted and incompatible with the old plaintext protocol, so it uses a new port.
export const SYNC_PORT = 47613;

/** Settings synced beside the change log, merged by id with tombstones. */
export const EXTRA_SYNC_KEYS = [
  KEYS.TEMPLATES,
  KEYS.SCHEDULE,
  KEYS.MEAL_TEMPLATES,
  KEYS.GYMS,
  KEYS.SYNC_TOMBSTONES,
] as const;

export const TOMBSTONE_KEYS = [
  KEYS.WORKOUTS,
  KEYS.TEMPLATES,
  KEYS.SCHEDULE,
  KEYS.MEALS,
  KEYS.MEAL_TEMPLATES,
  KEYS.GYMS,
] as const;

export type ExtraSyncKey = (typeof EXTRA_SYNC_KEYS)[number];
export type ExtraSyncData = Record<ExtraSyncKey, unknown>;
export type TombstoneKey = (typeof TOMBSTONE_KEYS)[number];
export type SyncTombstones = Record<TombstoneKey, string[]>;

/** A paired device: its writer device id and where it listens. */
export interface SyncPeer {
  device: string;
  host: string;
  port: number;
}

export interface PairingCode {
  host: string;
  port: number;
  secret: string;
}

const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const DEVICE_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

export function buildPairingCode({ host, port, secret }: PairingCode): string {
  if (!isValidHost(host) || !isValidPort(port) || !SECRET_PATTERN.test(secret)) {
    throw new Error("Invalid pairing details.");
  }
  return `fitnexx://sync?v=2&host=${encodeURIComponent(host)}&port=${port}&secret=${secret}`;
}

export function parsePairingCode(raw: string): PairingCode {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("This is not a Fitnexx sync code.");
  }
  if (url.protocol !== "fitnexx:" || url.hostname !== "sync") {
    throw new Error("This is not a Fitnexx sync code.");
  }
  if (url.searchParams.get("v") !== "2") {
    throw new Error("This sync code is from an older Fitnexx. Update both apps and pair again.");
  }
  const host = url.searchParams.get("host") ?? "";
  const port = Number(url.searchParams.get("port"));
  const secret = url.searchParams.get("secret") ?? "";
  if (!isValidHost(host) || !isValidPort(port) || !SECRET_PATTERN.test(secret)) {
    throw new Error("This is not a valid Fitnexx sync code.");
  }
  return { host, port, secret };
}

/** Reads a stored peer; anything else, including old version 1 pairings, is null. */
export function parseSyncPeer(value: unknown): SyncPeer | null {
  if (!isRecord(value) || value.v !== 2) return null;
  const { device, host, port } = value;
  if (typeof device !== "string" || !DEVICE_PATTERN.test(device)) return null;
  if (typeof host !== "string" || !isValidHost(host)) return null;
  if (typeof port !== "number" || !isValidPort(port)) return null;
  return { device, host, port };
}

export function parseSyncExtra(value: unknown): ExtraSyncData {
  if (!isRecord(value)) throw new Error("Invalid sync data.");
  const checks: Record<ExtraSyncKey, (item: unknown) => boolean> = {
    [KEYS.TEMPLATES]: (item) => isKeyedArray(item, "id"),
    [KEYS.SCHEDULE]: (item) => item === null || (isRecord(item) && typeof item.id === "string"),
    [KEYS.MEAL_TEMPLATES]: (item) => isKeyedArray(item, "id"),
    [KEYS.GYMS]: (item) => isKeyedArray(item, "id"),
    [KEYS.SYNC_TOMBSTONES]: isSyncTombstones,
  };
  for (const key of EXTRA_SYNC_KEYS) {
    if (!checks[key](value[key])) throw new Error(`Invalid sync field: ${key}`);
  }
  return value as ExtraSyncData;
}

/** Unions both sides by id, lets the newer item win conflicts and drops tombstoned items. */
export function mergeSyncExtra(local: ExtraSyncData, incoming: ExtraSyncData): ExtraSyncData {
  const tombstones = mergeTombstones(local[KEYS.SYNC_TOMBSTONES], incoming[KEYS.SYNC_TOMBSTONES]);
  const localSchedule = local[KEYS.SCHEDULE] as Record<string, unknown> | null;
  const incomingSchedule = incoming[KEYS.SCHEDULE] as Record<string, unknown> | null;
  const schedule = mergeSchedule(localSchedule, incomingSchedule);
  return {
    [KEYS.TEMPLATES]: removeDeleted(
      mergeBy(local[KEYS.TEMPLATES], incoming[KEYS.TEMPLATES], "id"),
      tombstones[KEYS.TEMPLATES],
    ),
    [KEYS.SCHEDULE]:
      schedule && tombstones[KEYS.SCHEDULE].includes(schedule.id as string) ? null : schedule,
    [KEYS.MEAL_TEMPLATES]: removeDeleted(
      mergeBy(local[KEYS.MEAL_TEMPLATES], incoming[KEYS.MEAL_TEMPLATES], "id"),
      tombstones[KEYS.MEAL_TEMPLATES],
    ),
    [KEYS.GYMS]: removeDeleted(
      mergeBy(local[KEYS.GYMS], incoming[KEYS.GYMS], "id"),
      tombstones[KEYS.GYMS],
    ),
    [KEYS.SYNC_TOMBSTONES]: tombstones,
  };
}

export function createEmptySyncTombstones(): SyncTombstones {
  return {
    [KEYS.WORKOUTS]: [],
    [KEYS.TEMPLATES]: [],
    [KEYS.SCHEDULE]: [],
    [KEYS.MEALS]: [],
    [KEYS.MEAL_TEMPLATES]: [],
    [KEYS.GYMS]: [],
  };
}

export function parseSyncTombstones(value: unknown): SyncTombstones {
  if (!isSyncTombstones(value)) throw new Error("Invalid sync tombstones.");
  return value;
}

function mergeBy(local: unknown, incoming: unknown, key: "id"): Record<string, unknown>[] {
  const merged = new Map<string, Record<string, unknown>>();
  for (const item of local as Record<string, unknown>[]) merged.set(item[key] as string, item);
  for (const item of incoming as Record<string, unknown>[]) {
    const id = item[key] as string;
    const existing = merged.get(id);
    if (!existing) {
      merged.set(id, item);
      continue;
    }
    const localUpdated = typeof existing.updatedAt === "string" ? existing.updatedAt : "";
    const incomingUpdated = typeof item.updatedAt === "string" ? item.updatedAt : "";
    merged.set(id, incomingUpdated >= localUpdated ? item : existing);
  }
  return Array.from(merged.values());
}

function mergeSchedule(
  local: Record<string, unknown> | null,
  incoming: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!local) return incoming;
  if (!incoming) return local;
  const localUpdated = typeof local.updatedAt === "string" ? local.updatedAt : "";
  const incomingUpdated = typeof incoming.updatedAt === "string" ? incoming.updatedAt : "";
  return incomingUpdated >= localUpdated ? incoming : local;
}

function mergeTombstones(local: unknown, incoming: unknown): SyncTombstones {
  const result = createEmptySyncTombstones();
  for (const key of TOMBSTONE_KEYS) {
    result[key] = [
      ...new Set([...(local as SyncTombstones)[key], ...(incoming as SyncTombstones)[key]]),
    ];
  }
  return result;
}

function removeDeleted(
  items: Record<string, unknown>[],
  deletedIds: string[],
): Record<string, unknown>[] {
  const deleted = new Set(deletedIds);
  return items.filter((item) => !deleted.has(item.id as string));
}

function isSyncTombstones(value: unknown): value is SyncTombstones {
  return (
    isRecord(value) &&
    TOMBSTONE_KEYS.every(
      (key) => Array.isArray(value[key]) && value[key].every((id) => typeof id === "string"),
    )
  );
}

function isKeyedArray(value: unknown, key: "id"): boolean {
  return (
    Array.isArray(value) && value.every((item) => isRecord(item) && typeof item[key] === "string")
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidHost(host: string): boolean {
  const parts = host.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => {
      const value = Number(part);
      return /^\d{1,3}$/.test(part) && value >= 0 && value <= 255;
    }) &&
    host !== "0.0.0.0"
  );
}

function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port > 0 && port <= 65535;
}
