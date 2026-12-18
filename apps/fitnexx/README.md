# Fitnexx

Privacy-first, local-first fitness tracker (Expo SDK 57, React Native, expo-router, Tamagui, zustand).
Workouts, meals, body metrics, gym check-ins, AI coaching, and device-to-device sync.

Imported from the standalone `DevDAJ/fitnexx` repo (mobile app only). Its backend lives in
[`apps/web`](../web/README.md) under `/api/v1/fitnexx/*`; point `EXPO_PUBLIC_API_URL` at that server
(locally `http://localhost:3001`, run with `vp run web#dev`).

## Screenshots

Android dev build on generated demo data (see [Demo data](#demo-data)). Shown in light or dark to match your GitHub theme; `docs/screenshots/*-light.jpg` hold the light set.

| Dashboard                                                                                                                                                                             | Workout logging                                                                                                                                                                                         | Workout history                                                                                                                                                                                         | Meals                                                                                                                                                                     | Muscles                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <picture><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/dashboard-light.jpg"><img src="docs/screenshots/dashboard.jpg" alt="Dashboard" width="180"></picture> | <picture><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/workout-logging-light.jpg"><img src="docs/screenshots/workout-logging.jpg" alt="Workout logging" width="180"></picture> | <picture><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/workout-history-light.jpg"><img src="docs/screenshots/workout-history.jpg" alt="Workout history" width="180"></picture> | <picture><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/meals-light.jpg"><img src="docs/screenshots/meals.jpg" alt="Meals" width="180"></picture> | <picture><source media="(prefers-color-scheme: light)" srcset="docs/screenshots/muscles-light.jpg"><img src="docs/screenshots/muscles.jpg" alt="Muscles" width="180"></picture> |

## Layout

| Path                  | What                                                       |
| --------------------- | ---------------------------------------------------------- |
| `app/`                | expo-router screens                                        |
| `components/`, `lib/` | UI and app logic (tests live next to code as `*.test.ts`)  |
| `android/`            | Native Android project (release builds via GitHub Actions) |
| `docs/ai-setup.md`    | Supabase, RevenueCat, AI chat and food analysis setup      |

Shared schema migrations: [`packages/db`](../../packages/db) (`@devdaj/db`), one Supabase project for all apps.

## Development

From the repo root:

```bash
bun install
cp .env.example .env
vp run fitnexx#dev        # expo start
vp run fitnexx#test       # unit tests (Vite+ / Vitest)
vp check                  # lint, format, type check (whole repo)
```

Or from `apps/fitnexx`: `vp run tunnel`, `vp run android`, `vp run ios`.

### Demo data

Set `EXPO_PUBLIC_FITNEXX_DEMO=1` in `.env` and restart Metro (`expo start -c`) to run a dev
build on about 90 days of generated workouts, meals, weigh-ins and water. Demo mode opens
`fitnexx-demo.db` instead of `fitnexx-data.db`, prefixes every AsyncStorage key with
`fitnexx_demo:` (so sign-in, sync pairing and settings start fresh), and never opens the shared
`data.db`. Your real log is not read or written; unset the flag to get it back. Release builds
ignore the flag. To reseed, use Settings › Clear All Data while in demo mode, which only clears
the demo copy.

## Releases

Push a tag `fitnexx-vX.Y.Z` (or run the workflow manually) to trigger
[`.github/workflows/fitnexx-android-release.yml`](../../.github/workflows/fitnexx-android-release.yml),
which builds a signed AAB/APK and attaches them to a GitHub release.

## Data shared with other DevDAJ apps

Workouts (with exercises and sets), meals, body metrics, water, weight unit and calorie goal
live in a private SQLite database (`fitnexx-data.db`, tables in
[`lib/sharedData.ts`](lib/sharedData.ts)) that other apps cannot read. After each change Fitnexx
refreshes three summary views in its shared [`@devdaj/app-data`](../../packages/app-data/README.md)
database: `public_v1_workouts`, `public_v1_daily_nutrition` and `public_v1_body_weight`
(columns in [`lib/publicData.ts`](lib/publicData.ts)). Never edit a published view; add a
`public_v2_*` view beside it. Every change to the private database goes through
`@devdaj/app-data`'s writer, which records it in a change log for sync. Installs from before this
change copy their old shared tables into the private database once, then the shared copies are dropped.

Templates, schedule, gyms (they include locations), reminders, Pro status, AI settings and sync
secrets stay private in AsyncStorage. Data from older versions is copied into SQLite once, on
first launch.

## Encrypted backups

Settings > Export Encrypted Backup seals the change log and the private settings above into one
file with the shared data key. The first export asks for a passphrase (eight characters or more)
and shows the recovery key once; store it, because without the passphrase it is the only way back
in. Importing an encrypted backup merges it into this device. Old plain `.json` backups still
import, and they replace all data.

Encryption needs a native dev build because `react-native-libsodium` is native, so Expo Go and the
web build do not offer export. iOS also needs the keychain access group `tech.devdaj.shared`
enabled for the Fitnexx app id in the Apple Developer portal.

## Local sync

Settings > Local Sync pairs two phones on the same Wi-Fi. The device with the data key shows a
one-time QR code (valid five minutes, one attempt); the scanning device receives only the
passphrase-wrapped key and asks for the passphrase or recovery key once. After that, paired phones
sync on launch and on resume over TCP port 47613, exchanging only the change-log operations the
other lacks, sealed with the data key (`@devdaj/app-data/sync`). Templates, meal templates, gyms
and schedule travel sealed beside the log and merge by id with tombstones until they move into the
log. Phones on the old plaintext protocol cannot sync with this version: update both and pair
again.
