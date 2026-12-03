# Steady

A private habit tracker. Daily goals unlock a capped evening slot, and a small rules engine links every part of the day together: overruns, sleep, bedtime, urges, rewards and a weekly review.

No build step, no dependencies. Plain HTML, CSS and JavaScript modules.

## Run it

```bash
npm start        # serves the folder at http://localhost:5173
npm test         # runs the rules-engine tests (Node 20+)
```

ES modules and the service worker need a real web server; opening `index.html` as a file will not work.

## How the rules connect

| Rule | Trigger | Effect |
|---|---|---|
| Partial unlock | Each goal ticked | Unlocks an equal share of tonight's cap |
| Overrun | Minutes over the allowed time | Taken off tomorrow's slot |
| Earn back | Bonus block done the next day | Half of that penalty returned |
| Earlier bedtime | Overrun, or ending after slot end | Bed 30 min earlier (60 if over by 1h+), max 60 |
| Cool-off | 3h+ in one day | No slot the next day |
| Reset week | 2 overruns within 7 days | Ceiling 45 min |
| Sleep guard | Under 6h sleep | 15 min less that evening |
| Kept day | Within allowed and ended on time | Streak, +20 XP |
| Weekly treat | 6 of 7 kept days | Treat unlocked |
| Tighten | Two full weeks with 6+ kept | Suggests a cap 15 min lower |

All rule numbers live in `RULES` at the top of `js/engine.js`.

## Project layout

```
index.html            app shell
css/style.css         all styles (light and dark)
js/dates.js           date helpers
js/engine.js          rules engine (pure functions, fully tested)
js/store.js           state shape, defaults, migration, merge for sync
js/sync.js            optional encrypted Supabase sync
js/charts.js          calendar heatmap, minutes and sleep charts, trigger matrix
js/app.js             UI and event handling
sw.js                 service worker (offline)
manifest.webmanifest  install as an app
supabase/schema.sql   sync table with row-level security
tests/                node:test unit tests
```

## Install on your phone

Host the folder on any static host with HTTPS (Netlify, Vercel, Cloudflare Pages), open it on your phone, then:

- Android (Chrome): menu > Install app.
- iPhone (Safari): Share > Add to Home Screen.

It works offline after the first load. Slot notifications fire while the app is open or recently in the background; there is no push server.

## Sync phone and laptop (optional)

Data is stored only in the browser unless you turn this on.

1. Create a free project at supabase.com.
2. In SQL Editor, run `supabase/schema.sql`.
3. In Authentication > Providers, keep Email enabled. In the email template for "Magic Link", make sure `{{ .Token }}` is included so you receive a 6-digit code.
4. In Settings > API, copy the Project URL and the anon public key.
5. In Steady: Settings > Sync, paste both, sign in with the emailed code, choose a passphrase, Sync now.
6. Do the same on your other device with the same email and passphrase.

Everything is encrypted on the device with AES-256-GCM (key from your passphrase via PBKDF2, 250k rounds) before upload. Supabase only stores an unreadable blob. If you forget the passphrase, the synced copy cannot be recovered, but each device keeps its own local data.

Merging is newest-wins per day, per review and for settings; urge logs are combined.

## Privacy

- Neutral name and wording throughout.
- Optional PIN screen lock (hides the app; it is not encryption).
- Backup and restore as JSON from Settings.

## Ideas for next steps

- Export history to CSV.
- Custom number of goals with weights.
- Server push for slot reminders (needs a small backend).
- Monthly report page.
