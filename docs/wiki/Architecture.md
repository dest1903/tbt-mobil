# Architecture

[Türkçe](Mimari.md)

The app has no server of its own; it talks directly to tahribat.com.

```mermaid
flowchart LR
  subgraph Phone
    E["Screens<br>src/screens"] --> O["Session<br>session.tsx"]
    E --> A["Requests<br>api.ts"]
    O --> A
    B["Background check<br>alerts.ts"] --> A
    E --> Y["Data on the phone<br>local.ts, people.ts"]
    G["Sign-in page<br>WebView"]
  end
  A -->|"JSON and HTML"| S["tahribat.com"]
  G -->|"session cookie"| S
```

## Files

| File | Purpose |
| --- | --- |
| `App.tsx` | Tabs and navigation between screens |
| `src/api.ts` | Requests to the site, HTML parsing, date conversion |
| `src/session.tsx` | Session, online members, permissions |
| `src/alerts.ts` | Background check and phone notifications |
| `src/local.ts` | Drafts, reading position, read later, watched Reels |
| `src/people.ts` | Last poster of each topic; sequential request queue |
| `src/reelFeed.ts` | Reels ordering and resuming |
| `src/Html.tsx` | Converts forum HTML to React Native components |
| `src/rich.tsx` | Text formatting, toolbar, member suggestions |
| `src/lock.tsx`, `src/theme.tsx` | App lock, themes |
| `src/ui.tsx`, `src/cards.tsx` | Shared components and the list cache |
| `src/screens/` | Screens |

## Talking to the site

### Reading

Sections with a JSON endpoint use `/api/...`; the rest are read from the page's HTML. If the site's markup changes, update the `parse...` functions in `api.ts`.

### Writing

The site requires a CSRF token for every write. The token is kept in memory only.

```mermaid
sequenceDiagram
  participant U as App
  participant S as tahribat.com
  U->>S: Request the home page
  S-->>U: CSRF token inside the HTML
  U->>S: Write request with X-CSRF-TOKEN
  alt Token accepted
    S-->>U: Success
  else 400 response
    U->>S: Get a new token, try once more
    S-->>U: Result
  end
```

### Signing in

The site's sign-in page opens in a WebView. The session cookie is shared with API requests; the password never reaches the app's code.

### Rate limit

The site answers bursts of requests with 429. Parts that read in bulk send requests one after another, about 300-350 ms apart, and wait before continuing after a 429.

### Refresh intervals

| Data | Interval |
| --- | --- |
| Open chat | 10 seconds |
| Chat list | 30 seconds |
| Online members | 45 seconds |
| Notification check | 60 seconds while the app is open, at least 15 minutes while it is closed |

## Security

- **Content:** forum HTML is treated as untrusted. `Html.tsx` reduces it to a flat list of blocks, drops scripts and only opens `http`, `https` and `mailto` links externally.
- **Permissions:** hiding moderation buttons is only a convenience. The site checks permissions on every request.
- **Storage:** data on the phone is in AsyncStorage and is not encrypted; do not write secrets there.
