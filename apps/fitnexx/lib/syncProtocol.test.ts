import { describe, expect, test } from "vite-plus/test";
import { KEYS } from "./backupSchema";
import {
  buildPairingCode,
  createEmptySyncTombstones,
  type ExtraSyncData,
  mergeSyncExtra,
  parsePairingCode,
  parseSyncExtra,
  parseSyncPeer,
} from "./syncProtocol";

const SECRET = "A".repeat(43);

const emptyExtra = (): ExtraSyncData => ({
  [KEYS.TEMPLATES]: [],
  [KEYS.SCHEDULE]: null,
  [KEYS.MEAL_TEMPLATES]: [],
  [KEYS.GYMS]: [],
  [KEYS.SYNC_TOMBSTONES]: createEmptySyncTombstones(),
});

describe("sync protocol", () => {
  test("round-trips a version 2 pairing QR", () => {
    const pairing = { host: "192.168.1.14", port: 47613, secret: SECRET };
    expect(parsePairingCode(buildPairingCode(pairing))).toEqual(pairing);
  });

  test("rejects malformed and version 1 pairing codes", () => {
    expect(() => parsePairingCode("https://example.com")).toThrow();
    expect(() =>
      parsePairingCode(`fitnexx://sync?v=2&host=192.168.1.14&port=47613&secret=short`),
    ).toThrow();
    expect(() =>
      parsePairingCode(
        "fitnexx://sync?token=7ad36a11-8b9b-4e67-9a36-60f15441b1d2&host=192.168.1.14&port=47612",
      ),
    ).toThrow("older Fitnexx");
  });

  test("reads only version 2 stored peers", () => {
    const peer = { device: "abc123", host: "192.168.1.14", port: 47613 };
    expect(parseSyncPeer({ v: 2, ...peer })).toEqual(peer);
    expect(parseSyncPeer({ host: "192.168.1.14", port: 47612 })).toBeNull();
    expect(parseSyncPeer({ v: 2, ...peer, device: "bad-id" })).toBeNull();
  });

  test("rejects malformed extra data", () => {
    expect(() => parseSyncExtra({ ...emptyExtra(), [KEYS.GYMS]: "not an array" })).toThrow(
      KEYS.GYMS,
    );
    expect(() => parseSyncExtra({ ...emptyExtra(), [KEYS.SYNC_TOMBSTONES]: [] })).toThrow(
      KEYS.SYNC_TOMBSTONES,
    );
  });

  test("unions records and lets incoming conflicts win when neither has updatedAt", () => {
    const local = emptyExtra();
    local[KEYS.TEMPLATES] = [
      { id: "shared", name: "Local" },
      { id: "local", name: "Keep" },
    ];
    const incoming = emptyExtra();
    incoming[KEYS.TEMPLATES] = [
      { id: "shared", name: "Incoming" },
      { id: "remote", name: "Add" },
    ];

    expect(mergeSyncExtra(local, incoming)[KEYS.TEMPLATES]).toEqual([
      { id: "shared", name: "Incoming" },
      { id: "local", name: "Keep" },
      { id: "remote", name: "Add" },
    ]);
  });

  test("keeps the newer local template over an older incoming edit", () => {
    const local = emptyExtra();
    local[KEYS.TEMPLATES] = [
      { id: "t1", name: "Local edit", updatedAt: "2026-01-02T00:00:00.000Z" },
    ];
    const incoming = emptyExtra();
    incoming[KEYS.TEMPLATES] = [
      { id: "t1", name: "Older remote", updatedAt: "2026-01-01T00:00:00.000Z" },
    ];

    expect(mergeSyncExtra(local, incoming)[KEYS.TEMPLATES]).toEqual([
      { id: "t1", name: "Local edit", updatedAt: "2026-01-02T00:00:00.000Z" },
    ]);
  });

  test("keeps the newer local schedule over an older incoming schedule", () => {
    const local = emptyExtra();
    local[KEYS.SCHEDULE] = { id: "s1", name: "Local", updatedAt: "2026-01-02T00:00:00.000Z" };
    const incoming = emptyExtra();
    incoming[KEYS.SCHEDULE] = { id: "s1", name: "Remote", updatedAt: "2026-01-01T00:00:00.000Z" };

    expect(mergeSyncExtra(local, incoming)[KEYS.SCHEDULE]).toEqual({
      id: "s1",
      name: "Local",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
  });

  test("merging the merged value again converges", () => {
    const a = emptyExtra();
    a[KEYS.GYMS] = [{ id: "a" }];
    const b = emptyExtra();
    b[KEYS.GYMS] = [{ id: "b" }];
    b[KEYS.SYNC_TOMBSTONES] = { ...createEmptySyncTombstones(), [KEYS.GYMS]: ["a"] };
    const merged = mergeSyncExtra(a, b);
    expect(mergeSyncExtra(b, merged)).toEqual(merged);
    expect(merged[KEYS.GYMS]).toEqual([{ id: "b" }]);
  });

  test("propagates deletions with tombstones", () => {
    const local = emptyExtra();
    local[KEYS.GYMS] = [{ id: "deleted" }];
    local[KEYS.SCHEDULE] = { id: "old-schedule", name: "Old" };
    const incoming = emptyExtra();
    incoming[KEYS.SYNC_TOMBSTONES] = {
      ...createEmptySyncTombstones(),
      [KEYS.GYMS]: ["deleted"],
      [KEYS.SCHEDULE]: ["old-schedule"],
    };

    const merged = mergeSyncExtra(local, incoming);
    expect(merged[KEYS.GYMS]).toEqual([]);
    expect(merged[KEYS.SCHEDULE]).toBeNull();
    expect(merged[KEYS.SYNC_TOMBSTONES]).toEqual(incoming[KEYS.SYNC_TOMBSTONES]);
  });

  test("keeps a schedule unless it was explicitly deleted", () => {
    const local = emptyExtra();
    local[KEYS.SCHEDULE] = { id: "schedule", name: "Local" };
    expect(mergeSyncExtra(local, emptyExtra())[KEYS.SCHEDULE]).toEqual(local[KEYS.SCHEDULE]);
  });
});
