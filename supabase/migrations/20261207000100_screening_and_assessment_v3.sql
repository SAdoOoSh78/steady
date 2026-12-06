-- Steady — validated screening instruments, external results and professional assessments.
--
-- Three kinds of record are kept strictly apart:
--   validated     a recognised screening questionnaire answered in the app (BPS, CSBD-19),
--                 scored with the published rules; item answers are stored.
--   external      the total of a recognised instrument completed elsewhere (e.g. PPCS-18).
--   professional  the outcome of an assessment by a qualified professional, as reported by the user.
-- The app's own monitoring estimate stays in st_severity_assessments (formula severity-v3).

create table public.st_screenings (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind               text not null check (kind in ('validated', 'external', 'professional')),
  instrument         text not null check (length(instrument) between 1 and 80),
  instrument_version text not null default '' check (length(instrument_version) <= 40),
  completed_on       date not null default current_date,
  answers            jsonb not null default '{}'::jsonb,
  total              numeric,
  subscales          jsonb not null default '{}'::jsonb,
  cutoff             numeric,
  positive           boolean,
  interpretation     text not null default '' check (length(interpretation) <= 2000),
  professional_role  text check (professional_role is null or length(professional_role) <= 80),
  outcome            text check (outcome is null or outcome in ('diagnosis_given', 'no_diagnosis', 'ongoing', 'other')),
  diagnosis          text check (diagnosis is null or length(diagnosis) <= 200),
  notes              text not null default '' check (length(notes) <= 4000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (pg_column_size(answers) <= 20000)
);
create index st_screenings_user_idx on public.st_screenings (user_id, completed_on desc);

create trigger st_screenings_updated_at before update on public.st_screenings
  for each row execute function public.st_set_updated_at();

alter table public.st_screenings enable row level security;
create policy "owner can read"   on public.st_screenings for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner can insert" on public.st_screenings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner can update" on public.st_screenings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner can delete" on public.st_screenings for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.st_screenings from anon;

-- ---------------------------------------------------------------------------
-- Data management functions cover the new table
-- ---------------------------------------------------------------------------
create or replace function public.st_apply_retention(keep_days int)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cutoff date := current_date - keep_days;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if keep_days is null or keep_days < 30 then raise exception 'retention must be at least 30 days'; end if;
  delete from public.st_sessions                  where user_id = uid and session_date    < cutoff;
  delete from public.st_daily_checkins            where user_id = uid and checkin_date    < cutoff;
  delete from public.st_urge_events               where user_id = uid and occurred_at     < cutoff;
  delete from public.st_intrusive_thoughts        where user_id = uid and occurred_at     < cutoff;
  delete from public.st_emotional_assessments     where user_id = uid and assessment_date < cutoff;
  delete from public.st_identity_assessments      where user_id = uid and assessment_date < cutoff;
  delete from public.st_dependency_assessments    where user_id = uid and assessment_date < cutoff;
  delete from public.st_control_assessments       where user_id = uid and assessment_date < cutoff;
  delete from public.st_functional_impact         where user_id = uid and assessment_date < cutoff;
  delete from public.st_severity_assessments      where user_id = uid and assessment_date < cutoff;
  delete from public.st_screenings                where user_id = uid and completed_on    < cutoff;
  delete from public.st_ai_analyses               where user_id = uid and created_at      < cutoff;
  delete from public.st_activities                where user_id = uid and end_datetime    < cutoff;
  delete from public.st_daily_schedule_summaries  where user_id = uid and summary_date    < cutoff;
  delete from public.st_weekly_schedule_summaries where user_id = uid and week_start      < cutoff;
end;
$$;

create or replace function public.st_delete_all_my_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  delete from public.st_activities                where user_id = uid;
  delete from public.st_recurring_rules           where user_id = uid;
  delete from public.st_activity_categories       where user_id = uid;
  delete from public.st_daily_schedule_summaries  where user_id = uid;
  delete from public.st_weekly_schedule_summaries where user_id = uid;
  delete from public.st_templates                 where user_id = uid;
  delete from public.st_user_preferences          where user_id = uid;
  delete from public.st_sessions                  where user_id = uid; -- cascades to outcomes
  delete from public.st_daily_checkins            where user_id = uid;
  delete from public.st_urge_events               where user_id = uid;
  delete from public.st_intrusive_thoughts        where user_id = uid;
  delete from public.st_emotional_assessments     where user_id = uid;
  delete from public.st_identity_assessments      where user_id = uid;
  delete from public.st_dependency_assessments    where user_id = uid;
  delete from public.st_control_assessments       where user_id = uid;
  delete from public.st_functional_impact         where user_id = uid;
  delete from public.st_severity_assessments      where user_id = uid;
  delete from public.st_screenings                where user_id = uid;
  delete from public.st_goals                     where user_id = uid;
  delete from public.st_reminders                 where user_id = uid;
  delete from public.st_ai_analyses               where user_id = uid;
  delete from public.st_baseline_items            where user_id = uid;
  delete from public.st_profiles                  where id      = uid;
end;
$$;

revoke all on function public.st_apply_retention(int) from public, anon;
revoke all on function public.st_delete_all_my_data() from public, anon;
grant execute on function public.st_apply_retention(int) to authenticated;
grant execute on function public.st_delete_all_my_data() to authenticated;
