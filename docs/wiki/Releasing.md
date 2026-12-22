# Releasing

[Türkçe](Yayinlama.md)

```mermaid
flowchart LR
  C["Commit to dev"] --> P["dev → main<br>pull request"]
  P --> T["Type check"]
  T --> O["Approval and merge"]
  O --> A["Android APK"]
  O --> I["iOS IPA, unsigned"]
  A --> R["Releases<br>latest version"]
  I --> R
```

| Event | Result |
| --- | --- |
| Commit to `dev` | Nothing runs |
| `dev` → `main` pull request | Type check only |
| Merge into `main` | The APK and IPA are built and a new version is published |
| Merge that only changes documentation | No new version |

## Publishing a new version

1. Collect changes on `dev` and check them with `npm run typecheck`.
2. Raise `version` in both `app.json` and `package.json`.
3. Open a pull request from `dev` to `main`. Commits added while it is open do not restart the check.
4. Merge it with the approval of a code owner. Direct pushes to `main` are blocked.
5. About 20 minutes later the version appears on the [Releases](https://github.com/dest1903/tbt-mobil/releases) page, tagged `v<version>-<build>`.
6. Test the APK by installing it over the previous version on a phone.

The automated build sets the Android build number (`versionCode`); do not change it by hand.

## Signing key

Android only installs an update that is signed with the same key as the installed version. The key is never committed; it is kept under **Settings > Secrets and variables > Actions**:

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The keystore file, base64 encoded |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Without them the APK is signed with the public debug key and the release notes say so.

> [!CAUTION]
> If the key is lost, users can only install new versions after uninstalling the old one. Keep a backup in a safe place outside the repository.

## iOS

The IPA is unsigned; users install it [with their own Apple ID](Installation.md#iphone). The App Store and TestFlight require a paid Apple developer account and signing setup.

If the iOS build fails, the release contains only the APK. This can happen when GitHub has no free macOS machine; choose **Re-run failed jobs** on the run's page and the IPA is added to the same release.

## Wiki

The pages' source is the `docs/wiki` folder in the repository. Edit them there, not directly in the wiki. Then copy them:

```bash
git clone https://github.com/dest1903/tbt-mobil.wiki.git ../tbt-mobil.wiki
node docs/wiki-sync.js ../tbt-mobil.wiki
```

Finally, commit and push in the wiki clone.
