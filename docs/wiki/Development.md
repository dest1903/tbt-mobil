# Development

[Türkçe](Gelistirme.md)

## Requirements

- Node.js 22.13+ or 24
- JDK 17
- The Android SDK with a phone or an emulator
- macOS and Xcode for iOS

## Running the app

```bash
npm ci
npx expo run:android
```

The first command installs packages. The second generates the `android/` folder, builds the app and installs it. The `android/` and `ios/` folders are generated from `app.json`, so they are not committed; change native settings in `app.json`.

If native code has not changed, `npx expo start` is enough for later runs.

`npm run web` opens the interface in a browser, but no data loads because the site does not allow requests from other origins. To see data you need a proxy that serves the page and the site from the same address. Signing in does not work on the web.

## Checks

```bash
npm run typecheck
```

There are no automated screen tests. Open the screen you changed on a phone or an emulator. If you change the format of data stored on the phone, raise the version in its key (`reels-seen-v1` → `reels-seen-v2`) and test by installing over the previous version.

## Local release APK

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

Output: `android/app/build/outputs/apk/release/app-release.apk`. It is signed with Expo's public debug key; do not distribute it.
