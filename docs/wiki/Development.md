# Development

[Türkçe](Gelistirme.md)

## Requirements

| Tool | Version |
| --- | --- |
| Node.js | 22.13+ or 24 |
| JDK | 17 |
| Android SDK | With a phone or an emulator |
| Xcode | For iOS only, on macOS |

The app is written with Expo SDK 58, React Native 0.88 and TypeScript.

## Running the app

```bash
git clone https://github.com/dest1903/tbt-mobil.git
cd tbt-mobil
git switch dev
npm ci
npx expo run:android
```

The last command generates the `android/` folder, builds the app and installs it. If native code has not changed, `npx expo start` is enough for later runs. For iOS, use `npx expo run:ios`.

> [!NOTE]
> The `android/` and `ios/` folders are generated from `app.json` and are not committed. Change native settings in `app.json`, not in these folders.

### In a browser

`npm run web` opens the interface, but no data loads because the site does not allow requests from other origins. To see data you need a proxy that serves the page and the site from the same address. Signing in does not work in a browser.

## Checks

```bash
npm run typecheck
```

There are no automated screen tests. Before you submit:

- [ ] `npm run typecheck` passes
- [ ] You opened the changed screen on a phone or an emulator
- [ ] You checked it in the dark and light themes
- [ ] If the format of stored data changed, you raised the version in its key (`reels-seen-v1` → `reels-seen-v2`) and tested by installing over the previous version

## Local release APK

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

Output: `android/app/build/outputs/apk/release/app-release.apk`

> [!WARNING]
> This file is signed with Expo's public debug key. Do not distribute it; it also cannot be installed over a published version.

## Contributing

Branch from `dev` and open your pull request against `dev`. See the [contributing guide](https://github.com/dest1903/tbt-mobil/blob/main/CONTRIBUTING.md).
