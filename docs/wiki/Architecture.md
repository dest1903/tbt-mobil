# Architecture

[Türkçe](Mimari.md)

The app has no server of its own; it talks directly to tahribat.com.

## Files

| File | Purpose |
| --- | --- |
| `App.tsx` | Tabs and navigation between screens |
| `src/api.ts` | Every request to the site, HTML parsing, date conversion |
| `src/session.tsx` | Session, online members, permissions |
| `src/alerts.ts` | Background check and phone notifications |
| `src/local.ts` | Data kept on the phone: drafts, reading position, read later, watched Reels |
| `src/people.ts` | Last poster of each topic; sequential request queue |
| `src/reelFeed.ts` | Reels ordering and resuming |
| `src/Html.tsx` | Converts forum HTML to React Native components |
| `src/rich.tsx` | Text formatting, toolbar, member suggestions |
| `src/lock.tsx`, `src/theme.tsx` | App lock, themes |
| `src/ui.tsx`, `src/cards.tsx` | Shared components |
| `src/screens/` | Screens |

## Talking to the site

- **Reading:** sections with a JSON endpoint use `/api/...`; the rest are read from the page's HTML. If the site's markup changes, update the `parse...` functions in `api.ts`.
- **Writing:** the site requires a CSRF token for every write. The token is read from the home page, kept in memory only and refreshed once after a 400 response.
- **Signing in:** the site's sign-in page opens in a WebView. The session cookie is shared with API requests.
- **Rate limit:** the site answers bursts of requests with 429. Parts that read in bulk send requests one after another and wait.
- **Permissions:** hiding moderation buttons is only a convenience. The site checks permissions on every request.

## Security

Forum content is treated as untrusted. `Html.tsx` reduces it to a flat list of blocks, never processes scripts and only opens known link types externally.
