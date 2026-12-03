import { appData } from "@devdaj/app-data";
import { createKeyManager, type KeyManager } from "@devdaj/app-data/keys";
import { createCrypto } from "@devdaj/crypto";
import * as SecureStore from "expo-secure-store";
import sodium from "react-native-libsodium";
import { getBackupContext } from "./database";

type CryptoClient = ReturnType<typeof createCrypto>;

let cryptoPromise: Promise<CryptoClient> | null = null;

function getCrypto(): Promise<CryptoClient> {
  if (!cryptoPromise) {
    cryptoPromise = (async () => {
      await sodium.ready;
      return createCrypto(sodium);
    })();
    cryptoPromise.catch(() => {
      cryptoPromise = null;
    });
  }
  return cryptoPromise;
}

let keyManagerPromise: Promise<KeyManager> | null = null;

/** The one data key shared with sibling DevDAJ apps. */
export function getKeyManager(): Promise<KeyManager> {
  if (!keyManagerPromise) {
    keyManagerPromise = (async () => {
      const { publicDb } = await getBackupContext();
      if (!publicDb) throw new Error("Encrypted backups need the installed Fitnexx app.");
      const options: SecureStore.SecureStoreOptions = {
        accessGroup: appData.keychainGroup ?? undefined,
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      };
      return createKeyManager({
        crypto: await getCrypto(),
        secrets: {
          get: (name) => SecureStore.getItemAsync(name, options),
          set: (name, value) => SecureStore.setItemAsync(name, value, options),
          delete: (name) => SecureStore.deleteItemAsync(name, options),
        },
        ownDb: publicDb,
        siblings: ["pantry"],
        readSibling: (app, sql) => appData.query(app, sql),
      });
    })();
    keyManagerPromise.catch(() => {
      keyManagerPromise = null;
    });
  }
  return keyManagerPromise;
}

/** The sealing functions used by encrypted backups. */
export async function getBackupCrypto(): Promise<{
  sealBatch: CryptoClient["sealBatch"];
  openBatch: CryptoClient["openBatch"];
}> {
  const crypto = await getCrypto();
  return {
    sealBatch: (dataKey, plaintext, context) => crypto.sealBatch(dataKey, plaintext, context),
    openBatch: (dataKey, sealed, context) => crypto.openBatch(dataKey, sealed, context),
  };
}

/** The random source and sealing functions used by LAN sync sessions. */
export async function getSyncCrypto(): Promise<{
  generateDataKey: CryptoClient["generateDataKey"];
  sealBatch: CryptoClient["sealBatch"];
  openBatch: CryptoClient["openBatch"];
}> {
  const crypto = await getCrypto();
  return {
    generateDataKey: () => crypto.generateDataKey(),
    sealBatch: (dataKey, plaintext, context) => crypto.sealBatch(dataKey, plaintext, context),
    openBatch: (dataKey, sealed, context) => crypto.openBatch(dataKey, sealed, context),
  };
}
