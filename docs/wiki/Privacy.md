# Privacy and security

[Türkçe](Gizlilik.md)

**In short:** the app has no server of its own, contains no advertising or analytics code, and never sees your password.

## Your account

You sign in on the site's own page. The app does not read or store your password; it only uses the session cookie the site provides. **Çıkış yap** (Sign out) ends the session on the site.

## Stored on the phone

| Data | Why |
| --- | --- |
| Drafts | So unfinished text is not lost |
| Reading positions and the read-later list | So you can continue where you stopped |
| Watched Reels posts and the topics already read for Reels | So the same post does not come back |
| Recently seen lists, member names, vouching information | Faster start and fewer requests to the site |
| Theme, notification and lock choices | So your settings are kept |

This data is not encrypted and is not sent to the developers. **Signing out does not delete it**; to delete it, uninstall the app or clear its data on Android.

> [!NOTE]
> If your phone's backup is on, this data may be included in the backup in your Google or Apple account, like that of other apps.

## What the app connects to

| Address | When |
| --- | --- |
| `www.tahribat.com` | Always; the whole forum |
| `www.youtube.com`, `img.youtube.com` | When a topic or Reels contains a YouTube video |
| `api.fxtwitter.com` | When Reels contains an x.com post |
| Sites hosting pictures in messages | When showing pictures that members linked from elsewhere |

As in a browser, these sites can see your IP address.

## Permissions

| Permission | Use |
| --- | --- |
| Internet | Connecting to the site |
| Notifications | Showing new messages and replies; you can turn this off |
| Fingerprint, face | The app lock; the phone does the check and the app only learns the result |
| Photos | Adding only the pictures you choose |

The Android version does not request camera, microphone, location or contacts access.

## Forum content

Messages are treated as untrusted: scripts are never run. External links open in your browser.

## Reporting a vulnerability

Do not report vulnerabilities in a public issue. Use the **Report a vulnerability** button on the [Security](https://github.com/dest1903/tbt-mobil/security) page.
