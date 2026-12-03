-- Steady sync table. Run once in your Supabase project: SQL Editor > New query > paste > Run.
-- Each user has exactly one row holding an encrypted blob. The server cannot read it.

create table if not exists public.steady_vault (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  blob       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.steady_vault enable row level security;

create policy "own row: read"   on public.steady_vault for select using (auth.uid() = user_id);
create policy "own row: insert" on public.steady_vault for insert with check (auth.uid() = user_id);
create policy "own row: update" on public.steady_vault for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own row: delete" on public.steady_vault for delete using (auth.uid() = user_id);
