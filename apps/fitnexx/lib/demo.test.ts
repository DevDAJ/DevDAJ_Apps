import { describe, expect, it, vi } from "vite-plus/test";
import { namespaceStorage } from "./demo";

vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
});
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));

function memoryStorage(seed: Record<string, string>) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: async (k: string) => map.get(k) ?? null,
    setItem: async (k: string, v: string) => void map.set(k, v),
    removeItem: async (k: string) => void map.delete(k),
    mergeItem: async (k: string, v: string) => void map.set(k, v),
    multiGet: async (keys: readonly string[]) => keys.map((k) => [k, map.get(k) ?? null]),
    multiSet: async (pairs: readonly (readonly [string, string])[]) =>
      pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys: readonly string[]) => keys.forEach((k) => map.delete(k)),
    multiMerge: async (pairs: readonly (readonly [string, string])[]) =>
      pairs.forEach(([k, v]) => map.set(k, v)),
    getAllKeys: async () => [...map.keys()],
    clear: async () => map.clear(),
  };
}

describe("namespaceStorage", () => {
  it("never reads, overwrites or clears keys outside the prefix", async () => {
    const storage = memoryStorage({ fitnexx_pro: "true", fitnexx_sync_peer: "{}" });
    namespaceStorage(storage as never, "demo:");

    expect(await storage.getItem("fitnexx_pro")).toBeNull();
    await storage.setItem("fitnexx_pro", "false");
    await storage.multiSet([["fitnexx_water", "{}"]]);
    expect(await storage.multiGet(["fitnexx_pro", "fitnexx_water"])).toEqual([
      ["fitnexx_pro", "false"],
      ["fitnexx_water", "{}"],
    ]);
    expect((await storage.getAllKeys()).sort()).toEqual(["fitnexx_pro", "fitnexx_water"]);

    await storage.clear();
    expect(Object.fromEntries(storage.map)).toEqual({
      fitnexx_pro: "true",
      fitnexx_sync_peer: "{}",
    });
  });
});
