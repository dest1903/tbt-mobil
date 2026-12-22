<p align="center"><img src="assets/icon.png" width="112" alt="TBT Mobil emblem"></p>

# TBT Mobil

[Türkçe](README.md) · **English**

<p align="center">
  <a href="https://github.com/dest1903/tbt-mobil/wiki"><img src="docs/images/wiki.svg" alt="Wiki: guides and documentation"></a>
  <a href="https://github.com/dest1903/tbt-mobil/releases/latest/download/TBT-Mobil.apk"><img src="docs/images/indir-android.svg" alt="Download Android APK"></a>
  <a href="https://github.com/dest1903/tbt-mobil/releases/latest/download/TBT-Mobil.ipa"><img src="docs/images/indir-ios.svg" alt="Download iOS IPA"></a>
  <br><sub>These links always download the latest version. The iOS package is unsigned.</sub>
</p>

An open-source mobile app for reading, posting and messaging on the Turkish forum [tahribat.com](https://www.tahribat.com). Built with React Native and Expo. The app's interface is in Turkish.

| Feed | Forums | Light theme | Profile |
| --- | --- | --- | --- |
| ![Feed screen](docs/images/akis.png) | ![Forum areas](docs/images/forumlar.png) | ![Forum areas in the light theme](docs/images/forumlar-acik.png) | ![Profile and settings](docs/images/profil.png) |

<sub>Member names in the screenshots are hidden.</sub>

## Download

The latest APK is in the **Releases** section. Download `TBT-Mobil.apk` to an Android phone (Android 7 or later) and open it. If the phone asks, allow your browser to install unknown apps.

For iPhone, `TBT-Mobil.ipa` in the same place is unsigned; [sideload it with AltStore or Sideloadly](docs/wiki/Installation.md#iphone) using your own Apple ID.

## Features

- **Feed and forums:** active topics, forum areas, articles, search across the forum and inside a topic
- **Writing:** replies, quotes, new topics, image upload, formatting tools, `@member` suggestions and automatically saved drafts
- **Reels:** images and videos from topics in a vertical feed, newest first
- **Messaging:** private messages grouped into one chat per person, with export to plain text
- **Notifications:** phone notifications for new messages and replies
- **Members:** profiles, online members, medals and a family tree of who vouched for whom
- **Conveniences:** resume where you left off, read later, favourites, followed topics
- **Appearance and security:** dark, dim and light themes; app lock with fingerprint, face or screen lock

## Privacy

- You sign in on the site's own page. The app does not read or store your password.
- The app has no server of its own and contains no analytics or advertising code.
- Drafts, reading positions and settings are kept on the phone and are not sent to the developers. If the phone's backup is on, they may be included in your Google or Apple backup.
- YouTube videos in topics load from YouTube, and x.com posts in Reels load through `api.fxtwitter.com`. Images in posts load from wherever they are hosted.

## Development

You need [Node.js](https://nodejs.org) 22.13+ or 24, JDK 17 and the Android SDK.

```bash
npm ci
npx expo run:android
```

Run the type check before pushing:

```bash
npm run typecheck
```

More: [Development](docs/wiki/Development.md) · [Architecture](docs/wiki/Architecture.md)

## Branches and automatic builds

| Event | Result |
| --- | --- |
| Commit to `dev` | Nothing runs |
| `dev` → `main` pull request opened | Type check only |
| Pull request merged | The APK and an unsigned IPA are built and added to **Releases** as the latest version |

More: [Releasing](docs/wiki/Releasing.md)

## Documentation and contributing

- [Wiki](https://github.com/dest1903/tbt-mobil/wiki): installation, usage, troubleshooting, privacy
- [Contributing guide](CONTRIBUTING.md)
- [Reporting a vulnerability](SECURITY.md)

## License

The source code is available under the [MIT license](LICENSE). The Tahribat name, its emblem and forum content are not covered by that license and belong to their owners.
