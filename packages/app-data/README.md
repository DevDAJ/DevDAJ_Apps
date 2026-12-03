# @devdaj/app-data

On-device data shared between DevDAJ apps. Each app keeps one SQLite database in its own folder,
and every other DevDAJ app on the phone can **read** it. That is what powers connected features,
for example another app showing today's Fitnexx calories.

```
<shared folder>/
  fitnexx/data.db      ← written only by Fitnexx
  <app_name>/data.db   ← written only by that app
```

|                | iOS                                       | Android                                                                 |
| -------------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| Shared folder  | App group `group.tech.devdaj.shared`      | Each app's private `files/devdaj/` folder                               |
| Reading others | Opens the other app's `data.db` read-only | Queries the other app's ContentProvider `tech.devdaj.app.<app>.appdata` |
| Who can read   | Apps in the app group (same Apple team)   | Apps holding `tech.devdaj.permission.APP_DATA` (same signing key)       |

## Use

```ts
import { appData } from "@devdaj/app-data";

// This app's own database (read/write).
const db = await appData.open();
await db.execAsync("CREATE TABLE IF NOT EXISTS daily_totals (day TEXT PRIMARY KEY, calories REAL)");
await db.runAsync("INSERT OR REPLACE INTO daily_totals VALUES (?, ?)", ["2026-11-18", 2140]);

// Another app's data (read-only). Same call on iOS and Android.
if (await appData.has("fitnexx")) {
  const rows = await appData.query<{ calories: number }>(
    "fitnexx",
    "SELECT calories FROM public_v1_daily_nutrition WHERE day = ?",
    ["2026-11-18"],
  );
}
```

`db` is a regular [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/) database.

## Set up an app

1. Its ids must be `tech.devdaj.app.<app_name>` on both platforms. The plugin refuses to build otherwise.
2. Add the dependency and plugin:

   ```json
   // package.json
   "@devdaj/app-data": "workspace:*", "expo-sqlite": "~57.0.5"

   // app.json
   "plugins": [["@devdaj/app-data", { "app": "fitnexx", "readsFrom": ["other_app"] }]]
   ```

   `readsFrom` lists the apps whose data this one reads. Android 11+ hides other apps unless they are listed.

3. **iOS:** create the app group `group.tech.devdaj.shared` and enable the keychain access group
   `tech.devdaj.shared` once in the Apple Developer portal, then enable both on every app id. The
   plugin writes `$(AppIdentifierPrefix)tech.devdaj.shared` into the entitlements, and Xcode expands
   the prefix at build time. All apps must be under the same team.
4. **Android:** sign every DevDAJ app with the **same release key**. The permission is
   signature-level, so a differently signed app can neither read the data nor be installed
   next to one that declares the permission.
5. Rebuild the native app (it adds native code). Apps with a committed `android/` folder, like
   Fitnexx, need the manifest `meta-data` added by hand (see below), because `expo prebuild` would
   overwrite their customisations.

   ```xml
   <meta-data android:name="tech.devdaj.appdata.APP_NAME" android:value="fitnexx"/>
   <!-- and, for each app in readsFrom, inside <queries>: -->
   <provider android:authorities="tech.devdaj.app.other_app.appdata"/>
   ```

## Rules

- **Everything in `data.db` is readable by the other apps.** Keep secrets and private data in a
  separate database or AsyncStorage.
- Other apps only read, and only `public_v<n>_*` views. Each app owns its schema and may change
  its tables freely; a breaking change to a view adds `public_v<n+1>_*` beside the old one.
- Values crossing apps are `TEXT`, `INTEGER`, `REAL` or `NULL`. BLOBs aren't shared (on Android they read back as `null`).
- Keep write transactions short. iOS terminates an app that is suspended while holding a lock in
  the shared container.
- On Android the provider keeps one connection open for the life of the process. Expo's SQLite and
  Android's SQLite are separate copies in the same process, and closing one copy's file handle would
  drop the other's locks.

## Change log (`@devdaj/app-data/changelog`)

Pure functions for sync, importable without Expo: a hybrid logical clock
(`hlcTick`, `hlcReceive`, sortable `encodeHlc` strings), the `Operation`
format (`set`, `increment`, `delete`, `purge_app`) with `parseOperation` for
untrusted input, and the merge rules (`applyOps`, `materialize`). Fields merge
last writer wins by HLC, counters merge as increments, deletes and app purges
hide everything older. Any order of the same operations gives the same result.
Design: [docs/roadmap.md](../../docs/roadmap.md#sync-and-encryption).

## Write helper (`@devdaj/app-data/writer`)

Every app writes its own tables through `openWriter(db, { app, keys,
newDeviceId })`. Each `write(table, changes)` applies `set`, `increment` and
`delete` changes and appends the matching operations to `_devdaj_log`, in one
transaction; `purge()` empties the app's tables and logs a `purge_app`. Calls
are serialized, and `opsSince(seq)` reads the log back (validated) for sync.
Use `transaction(async (tx) => { ... })` for one user action spanning several
tables: `tx.write`, `tx.purge`, `tx.getFirst` and `tx.getAll` share the open
transaction on the same connection, so all writes commit or roll back together.
A `tx` handle used after its task finishes throws. Each table needs a single
primary-key column. `importOps(ops)` adds operations received from another
device or a backup to the log, rebuilds every keyed table from the full log and
returns how many were new. `versionVector()` and `opsAfter(vector)` report
exactly which operations another device is missing.

## Data key (`@devdaj/app-data/keys`)

One random 32-byte data key per user, shared by every DevDAJ app. It is created only when the user
first turns on export or sync. Wrapped copies live in `_devdaj_keys` in each app's shared `data.db`,
so siblings can read them by design; the raw key never goes into that database.

|         | Raw key                                                  | What siblings share                                 |
| ------- | -------------------------------------------------------- | --------------------------------------------------- |
| iOS     | Keychain access group `<TeamID>.tech.devdaj.shared`      | The same keychain entry, with no prompt             |
| Android | Each app's own secure store (keystores cannot be shared) | Passphrase- and recovery-wrapped blobs in `data.db` |

A newly installed sibling has no raw key: `status()` reports `locked`, and the app asks for the
passphrase once. Blobs read from any database are validated before use, and the blob with the newest
`updated_at` wins.

Wire it up in the app, where every dependency is injected:

```ts
import { appData } from "@devdaj/app-data";
import { createKeyManager } from "@devdaj/app-data/keys";
import { createCrypto } from "@devdaj/crypto";
import * as SecureStore from "expo-secure-store";
import sodium from "react-native-libsodium";

await sodium.ready;
const options: SecureStore.SecureStoreOptions = {
  accessGroup: appData.keychainGroup ?? undefined,
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
const keys = createKeyManager({
  crypto: createCrypto(sodium),
  secrets: {
    get: (name) => SecureStore.getItemAsync(name, options),
    set: (name, value) => SecureStore.setItemAsync(name, value, options),
    delete: (name) => SecureStore.deleteItemAsync(name, options),
  },
  ownDb: await appData.open(),
  siblings: ["pantry", "garage"],
  readSibling: (app, sql) => appData.query(app, sql),
});
```

`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` keeps the key out of iCloud Keychain. The full keychain group
is `$(AppIdentifierPrefix)tech.devdaj.shared`; enable it for **every app id** in the Apple Developer
portal, like the app group, or siblings will not see the key.

`setup(passphrase)` returns a recovery key to show once for printing. Never store it. Use
`unlockWithPassphrase`, `unlockWithRecoveryKey` and `changePassphrase` for the rest.

## Encrypted backup (`@devdaj/app-data/backup`)

`createBackup` writes one JSON file with the wrapped passphrase and recovery keys plus every
logged operation sealed with the data key. The file has no plaintext rows. Each batch is sealed
with its own context (app, creation time, batch index and count), so a dropped or reordered batch
cannot be opened.

```ts
import { createBackup, restoreBackup } from "@devdaj/app-data/backup";

const text = await createBackup({ app, writer, keys, crypto });
// Later, on this or another device:
const { imported } = await restoreBackup({
  app,
  text,
  writer,
  keys,
  crypto,
  unlock: { passphrase: "..." }, // omit when the key is already unlocked
});
```

Restore merges rather than replaces: existing local operations stay, imported operations are
added to the log, and every keyed table is rebuilt from the full log. A fresh device imports the
wrapped keys from the file and needs the passphrase or recovery key once. Failures are
`BackupError` with code `invalid_file`, `wrong_app`, `locked` or `wrong_key`. `crypto` is
`{ sealBatch, openBatch }`, normally from `createCrypto(sodium)`.

`createBackup({ ..., extra })` seals app settings that live outside the change log, and restore
returns them as `extra` for the app to validate and apply.

## Sync sessions (`@devdaj/app-data/sync`)

The session layer is transport-agnostic. A transport supplies a `SyncChannel` with `send(text)` and
`receive()` for whole messages in order; it owns framing, timeouts and closing. Every payload is a
JSON object with `t`, `v: 2` and `app`, and every secret payload is a base64url sealed box bound to
a context (pairing secret, session, step), so a reordered or replayed message cannot be opened.

Pairing uses a one-time secret from the responder's QR code:

```ts
import { createPairingSecret, handleIncoming, pairWithPeer } from "@devdaj/app-data/sync";

// Responder on the listening side, once per incoming connection:
await handleIncoming(ctx, channel, {
  takePairingSecret: () => takeOnce(), // returns and clears the current secret, else null
  onPeer: (peer) => rememberPeer(peer),
});

// Initiator after scanning the QR code:
const { device } = await pairWithPeer(ctx, channel, secret);
```

The initiator seals its `{ device, host, port }` with the secret. The responder opens it, consumes
the secret whether or not it matches, and seals back the wrapped passphrase and recovery keys. A
fresh device imports those wrapped keys but still needs its passphrase before it can decrypt
anything, so the secret never carries the raw data key. A second attempt with the same secret fails
with `wrong_secret`.

A sync runs four steps, both sides holding the data key:

1. The initiator picks a random `session` and seals its `{ device, host, port, vector }`.
2. The responder seals its vector and every operation the initiator lacks.
3. The initiator imports those operations, then seals its own missing operations.
4. The responder imports them, merges any extras and answers `done`.

Every operation the peer lacks travels in one sealed message. That is fine for months of personal
data; page it when logs grow past about 10 MB. `syncWithPeer(ctx, channel)` is the initiator and
resolves with `{ imported, peer }` after `done`. `handleIncoming` is the responder and resolves with
`{ kind, imported, peer }`, where `kind` is `pair` or `sync`.

Optional app settings live outside the change log behind a `SyncExtra` hook: `get()` returns the
local value, and `merge(remote)` validates and stores the merged result, which the initiator sends
back so both sides keep the same value.

`ctx` is `{ app, writer, keys, crypto, self }`, where `self` is this device's `writer.device`, host
and listening port. Failures are `SyncError` with a stable code: `protocol`, `wrong_app`,
`wrong_secret`, `wrong_key`, `locked`, `version` or `busy`. `crypto` is
`{ generateDataKey, sealBatch, openBatch }`, normally from `createCrypto(sodium)`.
`createPairingSecret(crypto)` returns the base64url 32-byte secret to put in the QR code.

## Development

From `packages/app-data`: `vp test`, `tsc --noEmit`. From the repo root:
`bun run ready` is the full gate.
