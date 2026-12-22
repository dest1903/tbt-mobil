# Releasing

[Türkçe](Yayinlama.md)

## Flow

1. Changes are collected on the `dev` branch.
2. For a new version, raise `version` in both `app.json` and `package.json`.
3. Open a pull request from `dev` to `main`. Only the type check runs. Later commits to `dev` do not start another run, so check them yourself with `npm run typecheck` before pushing.
4. One of the reviewers approves the pull request. Nobody pushes to `main` directly.
5. When the pull request is merged, the APK and an unsigned IPA are built and added to **Releases** as the latest version, tagged `v<version>-<build>`.

Merges that only change documentation do not create a release. CI sets the Android build number (`versionCode`).

## Signing key

Android only installs an update that is signed with the same key as the installed version. The key is never committed; it is kept under **Settings > Secrets and variables > Actions**:

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The keystore file, base64 encoded |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Without them the APK is signed with the public debug key and the release notes say so.

If you lose the key, users can only install new versions after uninstalling the old one. Keep a backup.

## iOS

The IPA is built together with the APK on merge. It is unsigned, and people sideload it with their own Apple ID using AltStore or Sideloadly. If the iOS build fails, the release contains only the APK. This can happen when GitHub has no free macOS machine; choose **Re-run failed jobs** on the run's page and the IPA is added to the same release.

The App Store and TestFlight require a paid Apple developer account and signing setup.

## Wiki

The wiki's source is the `docs/wiki` folder. Edit pages there, then copy them to the wiki repository. Wiki page links have no `.md` extension, so remove it when copying.
