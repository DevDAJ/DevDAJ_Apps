# Ledger (capture spike)

Minimal Expo app that proves an app-local Expo native module can capture banking and wallet notifications on Android via a `NotificationListenerService`, with an app allowlist and passcode discard. Nothing leaves the device.

## What it proves

- An Expo module inside `apps/ledger/modules/notification-capture` is autolinked and runs on Android.
- A bound `NotificationListenerService` can read notifications from allowlisted packages while the app is in use, in the background, and after the app is swiped away from recents (captures are stored and shown on next open).
- Notifications that look like passcodes (a passcode keyword plus a 4 to 8 digit code) are discarded before anything is stored.

## Run

This needs a real Android phone (notification access is not meaningful on most emulators) and a dev build. Expo Go cannot load the local native module.

```bash
bun install
vp run ledger#android
```

Run the command from the repo root with a real Android device connected over USB.

If a Gradle init script in `~/.gradle/init.d` points at a repository mirror you
cannot reach, build with a separate Gradle home, which skips it:

```bash
GRADLE_USER_HOME="$HOME/.gradle-devdaj" vp run ledger#android
```

The passcode filter's unit test runs from `apps/ledger/android` (after a first
build or `bunx expo prebuild`):

```bash
./gradlew :notification-capture:testDebugUnitTest
```

## Manual test checklist

1. Install and open the app on a real Android phone.
2. Tap "Open notification access settings" and grant notification access to Ledger.
3. Confirm the status changes to "Access granted".
4. Review the allowlist (one package name per line) and save it. The defaults are best guesses; confirm the real package names on your device.
5. Trigger a real bank or wallet notification while the app is open, then tap "Refresh" (or return to the app) and confirm it appears.
6. Trigger one while the app is in the background, then return and confirm it appears.
7. Swipe the app away from recents, trigger another notification, then open the app and confirm it appears. (Force-stop is different: Android unbinds the listener until the app is opened again, so captures during a force-stop are lost by design.)
8. Trigger an OTP or TAC notification and confirm it never appears in the list.

## Notes

- The passcode filter discards text containing a passcode keyword plus a 4 to 8 digit code before anything is stored.
- Captures are kept locally on device only (SharedPreferences queue, capped at 200). No network, no backend.
- Allowlisting the messaging app (for bank SMS) captures every SMS notification, personal ones included. Fine for the spike; the real app needs a per-sender filter.
- Words like "PIN" make the passcode filter discard a notification whenever it also has a 4 to 8 digit number, so some real transactions may be dropped. Erring towards discard is deliberate.
- Android only. On other platforms the app shows a short unsupported message.
