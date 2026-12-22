# Releasing

[Türkçe](Yayinlama.md)

## Flow

1. Changes are collected on the `dev` branch.
2. For a new version, raise `version` in both `app.json` and `package.json`.
3. Open a pull request from `dev` to `master`. The type check runs and a test APK is built; you will find it under **Artifacts** on the run's page.
4. When the pull request is merged, the APK is built again and added to **Releases** as the latest version, tagged `v<version>-<build>`.

Merges that only change documentation do not create a release. CI sets the Android build number (`versionCode`).

## Signing key

Android only installs an update that is signed with the same key as the installed version. The key is never committed; it is kept under **Settings > Secrets and variables > Actions**:

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The keystore file, base64 encoded |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Without them the APK is signed with the public debug key and the release notes say so. Pull request builds run unreviewed code, so they always use the debug key.

If you lose the key, users can only install new versions after uninstalling the old one. Keep a backup.

## iOS

Started manually with **Actions > iOS IPA > Run workflow**. It produces an unsigned IPA that people sideload with their own Apple ID using AltStore or Sideloadly.

## Wiki

The wiki's source is the `docs/wiki` folder. Edit pages there, then copy them to the wiki repository.
