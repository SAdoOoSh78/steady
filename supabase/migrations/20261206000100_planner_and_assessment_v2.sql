-- Steady v4: routine planner, templates, preferences, extended tracking and the
-- versioned 15-dimension estimated assessment. Additive: existing rows are kept.

-- ---------------------------------------------------------------------------
-- Sessions: optional maximum duration and a reflection after exceeding a limit
-- ---------------------------------------------------------------------------
alter table public.st_sessions
  add column if not exists max_duration     int  check (max_duration between 1 and 1440),
  add column if not exists limit_reflection text check (length(limit_reflection) <= 2000);

-- ---------------------------------------------------------------------------
-- Daily check-ins: thought duration/interference, next-day effects, distress
-- ---------------------------------------------------------------------------
alter table public.st_daily_checkins
  add column if not exists thought_duration_minutes int      check (thought_duration_minutes between 0 and 1440),
  add column if not exists thought_interference     smallint check (thought_interference between 0 and 10),
  add column if not exists concentration            smallint check (concentration between 0 and 10),
  add column if not exists fatigue                  smallint check (fatigue between 0 and 10),
  add column if not exists consumption_distress     smallint check (consumption_distress between 0 and 10),
  add column if not exists household_minutes        int      check (household_minutes between 0 and 1440);

-- ---------------------------------------------------------------------------
-- Loss-of-control snapshots: reduction attempts and returning after them
-- ---------------------------------------------------------------------------
alter table public.st_control_assessments
  add column if not exists reduction_attempts     int  not null default 0 check (reduction_attempts between 0 and 1000),
  add column if not exists returned_after_attempt int  not null default 0 check (returned_after_attempt between 0 and 1000),
  add column if not exists formula_version        text not null default 'control-v1';

alter table public.st_functional_impact
  add column if not exists formula_version text not null default 'functional-v1';

-- ---------------------------------------------------------------------------
-- Estimated assessment: every row records the formula version it was computed with,
-- so a later formula change never rewrites history.
-- ---------------------------------------------------------------------------
alter table public.st_severity_assessments
  add column if not exists formula_version  text not null default 'severity-v1',
  add column if not exists dimension_scores jsonb not null default '{}'::jsonb,
  add column if not exists category         text check (category in ('minimal', 'mild', 'moderate', 'high', 'very_high')),
  add column if not exists confidence       text check (confidence in ('low', 'moderate', 'high')),
  add column if not exists confidence_score numeric(5, 2) check (confidence_score between 0 and 100),
  add column if not exists report_json      jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- Goals: temporary break; reminders: planner-related types
-- ---------------------------------------------------------------------------
alter table public.st_goals drop constraint if exists st_goals_goal_type_check;
alter table public.st_goals add constraint st_goals_goal_type_check check (goal_type in (
  'max_session_minutes', 'max_daily_minutes', 'weekly_minutes', 'weekly_days',
  'non_consumption_days', 'sleep_protection', 'protected_commitment', 'break_period'));

alter table public.st_reminders drop constraint if exists st_reminders_reminder_type_check;
alter table public.st_reminders add constraint st_reminders_reminder_type_check check (reminder_type in (
  'daily_checkin', 'record_session', 'review_limit', 'protect_bedtime', 'weekly_assessment',
  'daily_reflection', 'weekly_review'));

-- ---------------------------------------------------------------------------
-- Preferences (one row per user, created lazily by the app)
-- ---------------------------------------------------------------------------
create table public.st_user_preferences (
  user_id                         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  goal_mode                       text not null default 'controlled_limit' check (goal_mode in (
    'track_only', 'reduce_gradually', 'controlled_limit', 'non_consumption_days', 'temporary_break', 'abstinence')),
  target_bedtime                  time not null default '23:00',
  target_wake                     time not null default '06:00',
  min_sleep_minutes               int  not null default 360 check (min_sleep_minutes between 180 and 720),
  preferred_sleep_minutes         int  not null default 480 check (preferred_sleep_minutes between 180 and 720),
  focus_start                     time not null default '10:00',
  focus_end                       time not null default '14:00',
  weekly_study_target_minutes     int  check (weekly_study_target_minutes between 0 and 10080),
  weekly_work_target_minutes      int  check (weekly_work_target_minutes between 0 and 10080),
  weekly_household_target_minutes int  check (weekly_household_target_minutes between 0 and 10080),
  weekly_exercise_target_minutes  int  check (weekly_exercise_target_minutes between 0 and 10080),
  default_intended_minutes        int  check (default_intended_minutes between 1 and 1440),
  default_max_minutes             int  check (default_max_minutes between 1 and 1440),
  planner_day_start               time not null default '05:00',
  planner_day_end_hour            smallint not null default 26 check (planner_day_end_hour between 18 and 30),
  discreet_reminders              boolean not null default true,
  info_panel                      boolean not null default true,
  dashboard_hidden                text[] not null default '{}',
  routine_setup_done              boolean not null default false,
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),
  check (min_sleep_minutes <= preferred_sleep_minutes)
);

-- ---------------------------------------------------------------------------
-- Planner: categories, recurring rules, activities
-- ---------------------------------------------------------------------------
create table public.st_activity_categories (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                  text not null check (length(name) between 1 and 60),
  group_key             text not null check (group_key in (
    'education', 'work', 'health', 'sleep', 'development', 'responsibilities', 'social', 'femdom', 'free_time', 'other')),
  color                 text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  weekly_target_minutes int check (weekly_target_minutes between 0 and 10080),
  protected             boolean not null default false,
  sort_order            int not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index st_activity_categories_user_idx on public.st_activity_categories (user_id, group_key, sort_order);

create table public.st_recurring_rules (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recurrence_type      text not null check (recurrence_type in ('daily', 'weekdays', 'weekends', 'weekly', 'interval')),
  weekdays             smallint[] not null default '{}',  -- 0 = Monday … 6 = Sunday (for 'weekly')
  start_date           date not null,
  end_date             date,
  "interval"           smallint not null default 1 check ("interval" between 1 and 52), -- weeks for 'weekly', days for 'interval'
  timezone             text not null check (length(timezone) between 1 and 64),
  enabled              boolean not null default true,
  -- The activity each occurrence is created from
  title                text not null check (length(title) between 1 and 120),
  category_id          uuid references public.st_activity_categories (id) on delete set null,
  kind                 text not null default 'regular' check (kind in ('regular', 'femdom_planned', 'femdom_reflection', 'non_consumption')),
  start_time           time not null,
  end_time             time not null,  -- earlier than start_time = ends the next day
  priority             text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  description          text check (length(description) <= 1000),
  max_duration         int check (max_duration between 1 and 1440),
  reminders            jsonb not null default '{}'::jsonb,
  exception_dates      date[] not null default '{}',     -- holidays and other skipped dates
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (end_date is null or start_date <= end_date),
  check (start_time <> end_time),
  check (recurrence_type <> 'weekly' or cardinality(weekdays) > 0),
  check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[])
);
create index st_recurring_rules_user_idx on public.st_recurring_rules (user_id, enabled);

create table public.st_activities (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title              text not null check (length(title) between 1 and 120),
  category_id        uuid references public.st_activity_categories (id) on delete set null,
  kind               text not null default 'regular' check (kind in ('regular', 'femdom_planned', 'femdom_reflection', 'non_consumption')),
  start_datetime     timestamptz not null,
  end_datetime       timestamptz not null,
  planned_duration   int generated always as ((extract(epoch from (end_datetime - start_datetime)) / 60)::int) stored,
  actual_duration    int check (actual_duration between 0 and 1440),
  priority           text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  status             text not null default 'planned' check (status in ('planned', 'in_progress', 'completed', 'partial', 'skipped', 'rescheduled')),
  description        text check (length(description) <= 1000),
  notes              text check (length(notes) <= 2000),
  recurrence_rule_id uuid references public.st_recurring_rules (id) on delete set null,
  occurrence_date    date,               -- the series date this occurrence was generated for
  is_exception       boolean not null default false, -- changed on its own; series edits leave it alone
  hidden             boolean not null default false, -- a deleted occurrence of a series (kept so it is not re-created)
  unplanned          boolean not null default false, -- logged afterwards, was not on the plan
  deviation_reason   text check (deviation_reason in ('unavoidable', 'consumption', 'choice', 'other')),
  max_duration       int check (max_duration between 1 and 1440),
  reminders          jsonb not null default '{}'::jsonb,
  related_session_id uuid references public.st_sessions (id) on delete set null,
  rescheduled_from   uuid references public.st_activities (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (end_datetime > start_datetime),
  check (end_datetime - start_datetime <= interval '24 hours')
);
create index st_activities_user_time_idx on public.st_activities (user_id, start_datetime);
create unique index st_activities_occurrence_uidx on public.st_activities (recurrence_rule_id, occurrence_date) where recurrence_rule_id is not null;
create index st_activities_session_idx on public.st_activities (related_session_id) where related_session_id is not null;

-- ---------------------------------------------------------------------------
-- Daily and weekly reflections (computed totals are snapshotted when saved)
-- ---------------------------------------------------------------------------
create table public.st_daily_schedule_summaries (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  summary_date      date not null,
  went_well         text check (length(went_well) <= 2000),
  postponed         text check (length(postponed) <= 2000),
  femdom_interfered text check (femdom_interfered in ('no', 'somewhat', 'yes')),
  followed_limits   text check (followed_limits in ('yes', 'partly', 'no', 'no_limit')),
  change_tomorrow   text check (length(change_tomorrow) <= 2000),
  snapshot          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, summary_date)
);

create table public.st_weekly_schedule_summaries (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start        date not null,
  went_well         text check (length(went_well) <= 2000),
  challenges        text check (length(challenges) <= 2000),
  femdom_interfered text check (femdom_interfered in ('no', 'somewhat', 'yes')),
  next_week_focus   text check (length(next_week_focus) <= 2000),
  snapshot          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, week_start),
  check (extract(isodow from week_start) = 1)
);

-- ---------------------------------------------------------------------------
-- Reusable templates (sessions, check-ins, assessments, activities, goals)
-- ---------------------------------------------------------------------------
create table public.st_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('session', 'checkin', 'assessment', 'activity', 'goal')),
  name       text not null check (length(name) between 1 and 80),
  payload    jsonb not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pg_column_size(payload) <= 20000)
);
create index st_templates_user_idx on public.st_templates (user_id, kind, sort_order);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['st_user_preferences', 'st_activity_categories', 'st_recurring_rules', 'st_activities',
    'st_daily_schedule_summaries', 'st_weekly_schedule_summaries', 'st_templates']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.st_set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['st_user_preferences', 'st_activity_categories', 'st_daily_schedule_summaries',
    'st_weekly_schedule_summaries', 'st_templates']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner can read" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "owner can insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "owner can update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "owner can delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end;
$$;

-- Rules and activities may only point at the user's own categories, rules and sessions.
alter table public.st_recurring_rules enable row level security;
create policy "owner can read" on public.st_recurring_rules for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner can delete" on public.st_recurring_rules for delete to authenticated using ((select auth.uid()) = user_id);
create policy "owner can insert" on public.st_recurring_rules for insert to authenticated
  with check ((select auth.uid()) = user_id
    and (category_id is null or exists (select 1 from public.st_activity_categories c where c.id = category_id and c.user_id = (select auth.uid()))));
create policy "owner can update" on public.st_recurring_rules for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
    and (category_id is null or exists (select 1 from public.st_activity_categories c where c.id = category_id and c.user_id = (select auth.uid()))));
revoke all on public.st_recurring_rules from anon;

alter table public.st_activities enable row level security;
create policy "owner can read" on public.st_activities for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner can delete" on public.st_activities for delete to authenticated using ((select auth.uid()) = user_id);
create policy "owner can insert" on public.st_activities for insert to authenticated
  with check ((select auth.uid()) = user_id
    and (category_id is null or exists (select 1 from public.st_activity_categories c where c.id = category_id and c.user_id = (select auth.uid())))
    and (recurrence_rule_id is null or exists (select 1 from public.st_recurring_rules r where r.id = recurrence_rule_id and r.user_id = (select auth.uid())))
    and (related_session_id is null or exists (select 1 from public.st_sessions s where s.id = related_session_id and s.user_id = (select auth.uid()))));
create policy "owner can update" on public.st_activities for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
    and (category_id is null or exists (select 1 from public.st_activity_categories c where c.id = category_id and c.user_id = (select auth.uid())))
    and (recurrence_rule_id is null or exists (select 1 from public.st_recurring_rules r where r.id = recurrence_rule_id and r.user_id = (select auth.uid())))
    and (related_session_id is null or exists (select 1 from public.st_sessions s where s.id = related_session_id and s.user_id = (select auth.uid()))));
revoke all on public.st_activities from anon;

-- ---------------------------------------------------------------------------
-- Data management functions now cover the planner tables too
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
