# Steady

A private behavioural monitoring app. It tracks consumption, sessions, urges, intrusive thoughts, emotional and identity attachment, psychological reliance, self-regulation and everyday functioning over time.

It is a personal self-monitoring tool. It does not diagnose anything. All scoring formulas are in [docs/FORMULAS.md](docs/FORMULAS.md).

## Stack

| Layer | Tools |
|---|---|
| App | Next.js 16 (App Router, server actions, route handlers), React 19, TypeScript |
| UI | Tailwind CSS 4 and shadcn/ui (Base UI) |
| Charts | Recharts |
| Forms and validation | React Hook Form and Zod (validated in the browser and again on the server) |
| Dates | date-fns and @date-fns/tz (everything is computed in your configured timezone) |
| Data and auth | Supabase: Postgres, Auth, Row Level Security on every table |
| Exports | pdf-lib (server-side PDF), plus CSV and JSON |
| Optional AI analysis | `@anthropic-ai/sdk`, model `claude-opus-5-5`, only with explicit consent |
| Tests | Vitest for the analytics engine |

## Setup

1. **Install dependencies.**

   ```bash
   npm install
   ```

2. **Create the database.** In the Supabase dashboard, open **SQL Editor**, paste [supabase/migrations/20261205000100_init.sql](supabase/migrations/20261205000100_init.sql) and run it. Or run `supabase db push` if the project is linked.

   All tables are prefixed `st_` so they can share a Supabase project with other apps.

3. **Set environment variables.** Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase: Settings > API). The publishable key is public; Row Level Security protects the data.
   - `ANTHROPIC_API_KEY` (optional, server-side only). This enables AI analysis after you consent in Settings.

4. **Configure Supabase Auth.** Under **Authentication > URL Configuration**, set the **Site URL** to your deployed URL and add `https://YOUR-SITE/auth/callback` to the redirect URLs. After creating your own account you can turn off new sign-ups (**Authentication > Providers > Email**).

5. **Run it.**

   ```bash
   npm run dev     # http://localhost:3000
   npm test        # analytics unit tests
   npm run build   # production build
   ```

## Deploy (Netlify)

`netlify.toml` builds with `npm run build`. Netlify runs Next.js natively, including server actions, route handlers and the proxy.

Add the same environment variables in **Site configuration > Environment variables**.

## Privacy and security

- Every user-owned table has Row Level Security (`auth.uid() = user_id`). The `anon` role has no table access.
- Pages render per request. Responses send `Cache-Control: private, no-store`, `X-Frame-Options: DENY`, HSTS, `noindex` and `no-referrer`.
- All input is validated with Zod on the server. Text is stripped of control characters. CSV exports neutralise spreadsheet formulas.
- There are no analytics, ads, public profiles or sharing. Fonts are self-hosted at build time.
- No media, URLs or explicit content are stored. Only behavioural metadata and optional non-explicit notes.
- **Data controls:** full export (JSON, sessions CSV, check-ins CSV), configurable retention (records older than *N* days are deleted), and **Delete all my data**.
- **AI analysis** is off by default. When on, only aggregated statistics are sent (never notes), and the exact payload can be inspected first.

## Project layout

```
src/app/(auth)        sign-in / sign-up
src/app/(app)         the 11 sections: dashboard, sessions, checkin, urges,
                      attachment, identity, impact, assessment, progress, reports, settings
src/app/actions       server actions (all mutations; re-validate and run under RLS)
src/app/api           report CSV/PDF and full data export
src/lib/analytics     pure, tested calculation engine (see docs/FORMULAS.md)
src/lib/data.ts       server-side data access
src/lib/validation.ts Zod schemas shared by client and server
src/proxy.ts          session refresh and auth redirects
supabase/migrations   database schema, RLS policies, data-management functions
```
