# Troubleshooting

[Türkçe](Sorun-Giderme.md)

## Installation

### "App not installed" or "package conflicts"

The version on the phone was signed with a different key. Uninstall it, then install the new one. Uninstalling deletes the drafts and read-later list on the phone.

### The app does not open on iPhone

The 7-day limit of a free Apple ID may have passed. Refresh the app with AltStore or Sideloadly. If it has never opened, check the [trust and Developer Mode steps](Installation.md#iphone).

## Notifications

### Notifications are late or missing

The site does not push notifications to phones. The phone runs the app in the background from time to time to check for new ones, and the phone decides when: on Android every 15 minutes at most, and less often in battery saver mode or on iPhone.

1. Check that **Profil > Telefon bildirimi** is on.
2. Allow notifications for TBT Mobil in the phone's settings.
3. On Android, exclude the app from battery restrictions.
4. Do not force-stop the app; checks do not run again until you open it.

## Connection and session

### "Bağlantı kurulamadı" (Could not connect)

Check your internet connection and whether [tahribat.com](https://www.tahribat.com) opens in a browser. If the site is down, the app cannot load anything.

### The site asked for a short break

The site stops answering for a short time when it receives many requests. Exporting, Reels and the family tree wait and continue on their own.

### "Oturum açılamadı" (Could not sign in)

Try again on the sign-in page. If you forgot your password, use the reset link on the same page.

### A section is empty or looks wrong

Some sections are read from the site's pages and can break when the site's design changes. Install the [latest version](https://github.com/dest1903/tbt-mobil/releases/latest) first; if that does not help, report it as described below.

## Reporting a bug

[Open a new issue](https://github.com/dest1903/tbt-mobil/issues/new) and include:

- The app version (the tag of the release you downloaded), phone model and operating system version
- The steps that reproduce the problem
- What you expected and what happened, with a screenshot if you have one

> [!IMPORTANT]
> Issues are public. Hide private messages and member details in screenshots. Report vulnerabilities on the [Security](https://github.com/dest1903/tbt-mobil/security) page, not in an issue.
