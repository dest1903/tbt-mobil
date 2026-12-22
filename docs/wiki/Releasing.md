# Releasing

[Türkçe](Yayinlama.md)

## Flow

1. Changes are collected on the `dev` branch.
2. For a new version, raise `version` in both `app.json` and `package.json`.
3. Open a pull request from `dev` to `main`. The type check runs and a test APK is built; you will find it under **Artifacts** on the run's page. Later commits to `dev` do not start another build.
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

Without them the APK is signed with the public debug key and the release notes say so. Pull request builds run unreviewed code, so they always use the debug key.

If you lose the key, users can only install new versions after uninstalling the old one. Keep a backup.

## iOS

The IPA is built together with the APK on merge. It is unsigned, and people sideload it with their own Apple ID using AltStore or Sideloadly. If the iOS build fails, the release contains only the APK.

Pull requests do not build iOS because it takes long. To test it, use **Actions > Derle ve yayınla > Run workflow** and pick `dev`; this does not publish a release.

The App Store and TestFlight require a paid Apple developer account and signing setup.

## Wiki

The wiki's source is the `docs/wiki` folder. Edit pages there, then copy them to the wiki repository. Wiki page links have no `.md` extension, so remove it when copying.
