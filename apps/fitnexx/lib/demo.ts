import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Dev-only demo mode (`EXPO_PUBLIC_FITNEXX_DEMO=1` in a dev build). It opens a separate SQLite
 * file, skips the shared `data.db`, and namespaces every AsyncStorage key, so the real log,
 * settings, sync pairing and sign-in are never read or written. Release builds ignore the flag.
 */
export const DEMO = __DEV__ && process.env.EXPO_PUBLIC_FITNEXX_DEMO === "1";

export const DEMO_PREFIX = "fitnexx_demo:";

type Storage = typeof AsyncStorage;
type Pair = readonly [string, string | null];

/** Rewrites `storage` in place so each key lives under `prefix` and `clear()` only drops those. */
export function namespaceStorage(storage: Storage, prefix: string): void {
  const raw = {
    getItem: storage.getItem.bind(storage),
    setItem: storage.setItem.bind(storage),
    removeItem: storage.removeItem.bind(storage),
    mergeItem: storage.mergeItem.bind(storage),
    multiGet: storage.multiGet.bind(storage),
    multiSet: storage.multiSet.bind(storage),
    multiRemove: storage.multiRemove.bind(storage),
    multiMerge: storage.multiMerge.bind(storage),
    getAllKeys: storage.getAllKeys.bind(storage),
  };
  const key = (k: string) => prefix + k;
  const own = async () => (await raw.getAllKeys()).filter((k) => k.startsWith(prefix));

  Object.assign(storage, {
    getItem: (k: string) => raw.getItem(key(k)),
    setItem: (k: string, v: string) => raw.setItem(key(k), v),
    removeItem: (k: string) => raw.removeItem(key(k)),
    mergeItem: (k: string, v: string) => raw.mergeItem(key(k), v),
    multiGet: async (keys: readonly string[]) =>
      (await raw.multiGet(keys.map(key))).map(
        ([k, v]: Pair) => [k.slice(prefix.length), v] as [string, string | null],
      ),
    multiSet: (pairs: readonly (readonly [string, string])[]) =>
      raw.multiSet(pairs.map(([k, v]) => [key(k), v] as [string, string])),
    multiRemove: (keys: readonly string[]) => raw.multiRemove(keys.map(key)),
    multiMerge: (pairs: readonly (readonly [string, string])[]) =>
      raw.multiMerge(pairs.map(([k, v]) => [key(k), v] as [string, string])),
    getAllKeys: async () => (await own()).map((k) => k.slice(prefix.length)),
    clear: async () => raw.multiRemove(await own()),
  });
}

if (DEMO) namespaceStorage(AsyncStorage, DEMO_PREFIX);
