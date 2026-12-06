# Steady

A private behavioural monitoring and routine-management app. It tracks consumption, sessions, urges, intrusive thoughts, emotional and identity attachment, psychological dependency, loss of control and everyday functioning over time. It combines three systems:

- **Monitoring:** records consumption and its psychological dimensions.
- **Estimated assessment:** 14 dimensions, five descriptive categories, a confidence level and a written explanation.
- **Daily and weekly planner:** recurring activities, drag and drop, protected sleep, optional planned sessions, and planned-versus-actual analysis.

It is a personal self-monitoring tool. It does not diagnose anything. All scoring formulas are in [docs/FORMULAS.md](docs/FORMULAS.md).

## Stack

| Layer | Tools |
|---|---|
| App | Next.js 16 static export (App Router, client-side data loading), React 19, TypeScript |
| Hosting | GitHub Pages, deployed by GitHub Actions on every push to `main` |
| UI | Tailwind CSS 4 and shadcn/ui (Base UI) |
| Charts | Recharts (hover, click-through to records, range brush, series toggles, day/week/month switch) |
| Planner | FullCalendar 6 (MIT core: time grid, day grid, list, drag and drop, resizing) |
| Forms and validation | React Hook Form and Zod; the database also enforces its own constraints |
| Dates | date-fns and @date-fns/tz (everything is computed in your configured timezone) |
| Data and auth | Supabase: Postgres, Auth, Row Level Security on every table |
| Exports | pdf-lib, CSV and JSON, all generated in the browser |
| Optional AI analysis | Supabase Edge Function `steady-ai` calling Claude (`claude-opus-5-5`), only with explicit consent |
| Tests | Vitest for the analytics engine |


## Demo mode (local only)

`npm run dev:demo` starts the app on http://localhost:3100 with an in-browser sample database (`src/lib/demo/`), so every page and interaction can be reviewed and tested without an account. Nothing is sent to Supabase; data lives in `localStorage` (`steady-demo-db-v1`; clear it to reset). Demo mode only exists in `next dev` — production builds and the GitHub Pages site never include it.

## How it works without a server

GitHub Pages only serves static files, so:

- Every page is plain HTML/JS. After sign-in, the browser loads data directly from Supabase with your own session. Row Level Security guarantees each account only reads and writes its own rows.
- Saving goes straight from the browser to Supabase (the former server actions are now plain functions in `src/app/actions`).
- Record pages use `?id=` (`/sessions/view/?id=…`) instead of dynamic route segments, so they can be exported statically.
- The sign-in check runs in the browser (`src/app/(app)/layout.tsx`); nothing private renders before it passes.
- AI analysis needs a secret key, so it runs in a Supabase Edge Function (`supabase/functions/steady-ai`). The browser sends only aggregated statistics; the function re-checks your consent, streams the answer and stores it.

## Setup

1. **Install dependencies.**

   ```bash
   npm install
   ```

2. **Create the database.** In the Supabase dashboard, open SQL Editor and run, in order:
   - `supabase/migrations/20261205000100_init.sql`
   - `supabase/migrations/20261206000100_planner_and_assessment_v2.sql`
   - `supabase/migrations/20261207000100_screening_and_assessment_v3.sql` (validated screening and professional assessments)

   If the Supabase project is linked, `supabase db push` does the same. All tables are prefixed `st_`, so they can share a Supabase project with other apps. The later migrations only add columns and tables, so existing data is kept.

3. **Set environment variables.** Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase: Settings > API). The publishable key is public; Row Level Security protects the data.

4. **Configure Supabase Auth.** Under Authentication > URL Configuration, set the Site URL to `https://sadooosh78.github.io/steady/` and add `https://sadooosh78.github.io/steady/auth/callback/` and `http://localhost:3000/auth/callback/` to the redirect URLs. After creating your own account you can turn off new sign-ups (Authentication > Providers > Email).

5. **Optional: AI analysis.** Deploy the function and add its secret:

   ```bash
   supabase functions deploy steady-ai
   supabase secrets set ANTHROPIC_API_KEY=...
   ```

   Or in the dashboard: Edge Functions > Secrets > add `ANTHROPIC_API_KEY`.

6. **Run it.**

   ```bash
   npm run dev     # http://localhost:3000
   npm test        # analytics unit tests
   npm run build   # static export into out/
   ```

## Deploy (GitHub Pages)

`.github/workflows/pages.yml` tests, builds and publishes the site on every push to `main`.

1. In the repository, open Settings > Pages and set Source to **GitHub Actions** (once).
2. Push to `main`. The site appears at `https://sadooosh78.github.io/steady/`.

The workflow uses the Supabase URL and publishable key written in it. To point at another project, add repository variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Settings > Secrets and variables > Actions > Variables).

## Privacy and security

- Every user-owned table has Row Level Security (`auth.uid() = user_id`). The `anon` role has no table access.
- The site is static. Pages contain no personal data: everything is loaded after sign-in, straight from Supabase, and every page sets `noindex` and `no-referrer`.
- All input is validated with Zod before saving, and the database enforces its own limits and checks. Text is stripped of control characters. CSV exports neutralise spreadsheet formulas.
- There are no analytics, ads, public profiles or sharing. Fonts are self-hosted at build time.
- No media, URLs or explicit content are stored. Only behavioural metadata and optional non-explicit notes.
- **Data controls:** full export (JSON, sessions CSV, check-ins CSV), configurable retention (records older than *N* days are deleted), and **Delete all my data**.
- **AI analysis** is off by default. When on, only aggregated statistics are sent (never notes), and the exact payload can be inspected first.

## Project layout

```
src/app/(auth)          sign-in / sign-up
src/app/(app)           the 15 sections: dashboard, sessions, checkin, urges, attachment,
                        identity, dependency, control, impact, assessment, progress
                        (trends, routine analytics, goals, tools), planner (day, week,
                        recurring, categories, setup), reports, settings (incl. templates)
src/app/actions         saving and deleting (run in the browser under RLS)
src/app/auth/callback   email confirmation links
src/components/client-page.tsx   loads each page's data in the browser
src/lib/analytics       pure, tested calculation engine (see docs/FORMULAS.md)
src/lib/planner         recurrence expansion, conflict checks, planned-vs-actual summaries
src/components/planner  the interactive calendar, activity editor and summaries
src/lib/data.ts         data access (Supabase, as the signed-in user)
src/lib/downloads.ts    JSON / CSV / PDF exports built in the browser
src/lib/validation.ts   Zod schemas
supabase/migrations     database schema (three migrations, apply in order), RLS policies,
                        data-management functions
supabase/functions      steady-ai Edge Function (AI analysis)
.github/workflows       GitHub Pages deployment
```
