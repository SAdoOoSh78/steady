-- Steady: private behavioural monitoring schema.
-- All tables are prefixed st_ because this Supabase project is shared with other apps.
-- Every user-owned table has Row Level Security: a user can only ever see or change their own rows.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.st_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per user, created lazily by the app on first visit)
-- ---------------------------------------------------------------------------
create table public.st_profiles (
  id              uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  timezone        text not null default 'Europe/Amsterdam' check (length(timezone) between 1 and 64),
  preferred_theme text not null default 'system' check (preferred_theme in ('light', 'dark', 'system')),
  settings_json   jsonb not null default '{}'::jsonb,
  onboarded_at    timestamptz
);

-- ---------------------------------------------------------------------------
-- Historical baseline (self-reported past values; never treated as current data)
-- ---------------------------------------------------------------------------
create table public.st_baseline_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category    text not null check (category in ('measurement', 'observation', 'attempt')),
  label       text not null check (length(label) between 1 and 200),
  value_text  text not null default '' check (length(value_text) <= 500),
  value_min   numeric,
  value_max   numeric,
  unit        text check (length(unit) <= 40),
  period_note text check (length(period_note) <= 200),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (value_min is null or value_max is null or value_min <= value_max)
);
create index st_baseline_items_user_idx on public.st_baseline_items (user_id, category, sort_order);

-- ---------------------------------------------------------------------------
-- Sessions
-- ---------------------------------------------------------------------------
create table public.st_sessions (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_date         date not null,
  start_time           time not null,
  end_time             time not null,
  -- Minutes between start and end. An end time earlier than the start time means the session crossed midnight.
  duration_minutes     int generated always as (
    case
      when end_time > start_time then (extract(epoch from (end_time - start_time)) / 60)::int
      else (extract(epoch from (end_time - start_time)) / 60 + 1440)::int
    end
  ) stored,
  session_type         text not null check (session_type in ('orgasm', 'gooning', 'other')),
  masturbation         boolean not null default false,
  orgasm               boolean not null default false,
  orgasm_count         smallint check (orgasm_count between 0 and 20),
  urge_before          smallint check (urge_before between 0 and 10),
  arousal_before       smallint check (arousal_before between 0 and 10),
  intended_duration    int check (intended_duration between 1 and 1440),
  difficulty_stopping  smallint check (difficulty_stopping between 0 and 10),
  lost_track_of_time   boolean not null default false,
  motivations          text[] not null default '{}' check (motivations <@ array[
    'sexual_desire', 'sexual_stimulation', 'curiosity', 'emotional_comfort', 'companionship',
    'loneliness', 'boredom', 'stress_relief', 'escaping_responsibilities', 'fantasy_world',
    'habit', 'other']::text[]),
  motivation_other     text check (length(motivation_other) <= 200),
  -- Control and self-regulation (section 12)
  planned              boolean,
  stop_attempts        smallint not null default 0 check (stop_attempts between 0 and 50),
  postponed_stopping   boolean not null default false,
  cancelled_plans      boolean not null default false,
  sacrificed_sleep     boolean not null default false,
  postponed_study_work boolean not null default false,
  broke_commitment     boolean not null default false,
  notes                text check (length(notes) <= 4000),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (end_time <> start_time),
  check (session_type <> 'orgasm' or orgasm),
  check (session_type <> 'gooning' or not orgasm),
  check (orgasm or coalesce(orgasm_count, 0) = 0)
);
create index st_sessions_user_date_idx on public.st_sessions (user_id, session_date desc, start_time desc);

create table public.st_session_outcomes (
  id                    uuid primary key default gen_random_uuid(),
  session_id            uuid not null unique references public.st_sessions (id) on delete cascade,
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  satisfaction          smallint not null check (satisfaction between 0 and 10),
  sexual_fulfilment     smallint not null check (sexual_fulfilment between 0 and 10),
  emotional_comfort     smallint not null check (emotional_comfort between 0 and 10),
  emptiness             smallint not null check (emptiness between 0 and 10),
  loneliness            smallint not null check (loneliness between 0 and 10),
  guilt                 smallint not null check (guilt between 0 and 10),
  desire_to_return      smallint not null check (desire_to_return between 0 and 10),
  desire_to_continue    smallint not null check (desire_to_continue between 0 and 10),
  -- Type-specific items (section 6), recorded only when relevant
  relaxation            smallint check (relaxation between 0 and 10),
  sexual_incompleteness smallint check (sexual_incompleteness between 0 and 10),
  missing_fantasy_world smallint check (missing_fantasy_world between 0 and 10),
  want_more_stimulation smallint check (want_more_stimulation between 0 and 10),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index st_session_outcomes_user_idx on public.st_session_outcomes (user_id);

-- ---------------------------------------------------------------------------
-- Daily check-ins
-- ---------------------------------------------------------------------------
create table public.st_daily_checkins (
  id                           uuid primary key default gen_random_uuid(),
  user_id                      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checkin_date                 date not null,
  -- 7.1 consumption
  consumed                     boolean not null default false,
  session_count                smallint not null default 0 check (session_count between 0 and 50),
  total_consumption_minutes    int not null default 0 check (total_consumption_minutes between 0 and 1440),
  masturbated                  boolean not null default false,
  orgasmed                     boolean not null default false,
  gooned                       boolean not null default false,
  -- 7.2 urges (0-10)
  urge_score                   smallint check (urge_score between 0 and 10),
  urge_enter_world             smallint check (urge_enter_world between 0 and 10),
  urge_difficulty_resisting    smallint check (urge_difficulty_resisting between 0 and 10),
  urge_emotional_comfort       smallint check (urge_emotional_comfort between 0 and 10),
  urge_prolonged_immersion     smallint check (urge_prolonged_immersion between 0 and 10),
  -- 7.3 intrusive thoughts
  thought_frequency            smallint check (thought_frequency between 0 and 10),
  intrusive_thought_score      smallint check (intrusive_thought_score between 0 and 10),
  thought_redirect_difficulty  smallint check (thought_redirect_difficulty between 0 and 10),
  thought_next_session_minutes int check (thought_next_session_minutes between 0 and 1440),
  thoughts_interrupted         boolean,
  -- 7.4 mood (0-10)
  happiness                    smallint check (happiness between 0 and 10),
  sadness                      smallint check (sadness between 0 and 10),
  loneliness                   smallint check (loneliness between 0 and 10),
  boredom                      smallint check (boredom between 0 and 10),
  stress                       smallint check (stress between 0 and 10),
  anxiety                      smallint check (anxiety between 0 and 10),
  emotional_emptiness          smallint check (emotional_emptiness between 0 and 10),
  satisfaction                 smallint check (satisfaction between 0 and 10),
  motivation                   smallint check (motivation between 0 and 10),
  -- 7.5 sleep
  bedtime                      time,
  wake_time                    time,
  sleep_duration               int check (sleep_duration between 0 and 1440),
  sleep_quality                smallint check (sleep_quality between 0 and 10),
  consumption_delayed_bedtime  boolean,
  thoughts_affected_sleep      boolean,
  -- 7.6 functioning
  study_hours                  numeric(4, 1) check (study_hours between 0 and 24),
  work_hours                   numeric(4, 1) check (work_hours between 0 and 24),
  exercise_minutes             int check (exercise_minutes between 0 and 1440),
  social_interaction_minutes   int check (social_interaction_minutes between 0 and 1440),
  household_done               boolean,
  important_tasks_completed    smallint check (important_tasks_completed between 0 and 100),
  tasks_postponed              smallint check (tasks_postponed between 0 and 100),
  interfered_commitments       boolean,
  functional_notes             text check (length(functional_notes) <= 4000),
  created_at                   timestamptz not null default now(),
  updated_at                   timestamptz not null default now(),
  unique (user_id, checkin_date)
);

-- ---------------------------------------------------------------------------
-- Urges and intrusive thoughts
-- ---------------------------------------------------------------------------
create table public.st_urge_events (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  occurred_at             timestamptz not null,
  intensity               smallint not null check (intensity between 0 and 10),
  duration_minutes        int check (duration_minutes between 0 and 1440),
  trigger_categories      text[] not null default '{}' check (trigger_categories <@ array[
    'loneliness', 'boredom', 'stress', 'sexual_desire', 'being_alone', 'at_computer', 'late_night',
    'after_studying', 'after_work', 'after_exercise', 'memories_fantasies', 'anticipation',
    'previous_session', 'other']::text[]),
  trigger_other           text check (length(trigger_other) <= 200),
  emotional_state         text check (length(emotional_state) <= 200),
  resulted_in_consumption boolean not null default false,
  resisted                boolean not null default false,
  redirected_attention    boolean not null default false,
  notes                   text check (length(notes) <= 4000),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index st_urge_events_user_time_idx on public.st_urge_events (user_id, occurred_at desc);

create table public.st_intrusive_thoughts (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  occurred_at                timestamptz not null,
  intensity                  smallint not null check (intensity between 0 and 10),
  frequency                  smallint check (frequency between 1 and 500),
  duration_minutes           int check (duration_minutes between 0 and 1440),
  context                    text check (length(context) <= 200),
  concentration_interference smallint check (concentration_interference between 0 and 10),
  redirection_difficulty     smallint check (redirection_difficulty between 0 and 10),
  led_to_urge                boolean not null default false,
  notes                      text check (length(notes) <= 4000),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);
create index st_intrusive_thoughts_user_time_idx on public.st_intrusive_thoughts (user_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- Questionnaire assessments (history is kept: one row per completed assessment)
-- ---------------------------------------------------------------------------
create table public.st_emotional_assessments (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assessment_date            date not null,
  companionship_score        numeric(4, 2) not null check (companionship_score between 0 and 10),
  comfort_score              numeric(4, 2) not null check (comfort_score between 0 and 10),
  separation_score           numeric(4, 2) not null check (separation_score between 0 and 10),
  emotional_attachment_score numeric(4, 2) not null check (emotional_attachment_score between 0 and 10),
  answers_json               jsonb not null,
  created_at                 timestamptz not null default now()
);
create index st_emotional_assessments_user_idx on public.st_emotional_assessments (user_id, assessment_date desc);

create table public.st_identity_assessments (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assessment_date            date not null,
  identity_association_score numeric(4, 2) not null check (identity_association_score between 0 and 10),
  belonging_score            numeric(4, 2) not null check (belonging_score between 0 and 10),
  identity_loss_concern      numeric(4, 2) not null check (identity_loss_concern between 0 and 10),
  identity_attachment_score  numeric(4, 2) not null check (identity_attachment_score between 0 and 10),
  answers_json               jsonb not null,
  created_at                 timestamptz not null default now()
);
create index st_identity_assessments_user_idx on public.st_identity_assessments (user_id, assessment_date desc);

create table public.st_dependency_assessments (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assessment_date          date not null,
  preoccupation_score      numeric(4, 2) not null check (preoccupation_score between 0 and 10),
  emotional_reliance_score numeric(4, 2) not null check (emotional_reliance_score between 0 and 10),
  reward_comparison_score  numeric(4, 2) not null check (reward_comparison_score between 0 and 10),
  perceived_need_score     numeric(4, 2) not null check (perceived_need_score between 0 and 10),
  answers_json             jsonb not null,
  created_at               timestamptz not null default now()
);
create index st_dependency_assessments_user_idx on public.st_dependency_assessments (user_id, assessment_date desc);

create table public.st_control_assessments (
  id                            uuid primary key default gen_random_uuid(),
  user_id                       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assessment_date               date not null,
  period_start                  date not null,
  period_end                    date not null,
  intended_duration_adherence   numeric(5, 2) check (intended_duration_adherence between 0 and 100),
  difficulty_stopping           numeric(4, 2) check (difficulty_stopping between 0 and 10),
  unsuccessful_control_attempts int not null default 0 check (unsuccessful_control_attempts between 0 and 1000),
  commitments_broken            int not null default 0 check (commitments_broken between 0 and 1000),
  control_score                 numeric(5, 2) check (control_score between 0 and 100),
  answers_json                  jsonb not null,
  created_at                    timestamptz not null default now(),
  check (period_start <= period_end)
);
create index st_control_assessments_user_idx on public.st_control_assessments (user_id, assessment_date desc);

create table public.st_functional_impact (
  id                          uuid primary key default gen_random_uuid(),
  user_id                     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assessment_date             date not null,
  education_impact            numeric(5, 2) check (education_impact between 0 and 100),
  work_impact                 numeric(5, 2) check (work_impact between 0 and 100),
  sleep_impact                numeric(5, 2) check (sleep_impact between 0 and 100),
  social_impact               numeric(5, 2) check (social_impact between 0 and 100),
  personal_development_impact numeric(5, 2) check (personal_development_impact between 0 and 100),
  overall_impact              numeric(5, 2) check (overall_impact between 0 and 100),
  answers_json                jsonb not null,
  notes                       text check (length(notes) <= 4000),
  created_at                  timestamptz not null default now()
);
create index st_functional_impact_user_idx on public.st_functional_impact (user_id, assessment_date desc);

create table public.st_severity_assessments (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  assessment_date          date not null,
  window_start             date not null,
  window_end               date not null,
  consumption_intensity    numeric(5, 2) check (consumption_intensity between 0 and 100),
  loss_of_control          numeric(5, 2) check (loss_of_control between 0 and 100),
  sexual_preoccupation     numeric(5, 2) check (sexual_preoccupation between 0 and 100),
  emotional_attachment     numeric(5, 2) check (emotional_attachment between 0 and 100),
  identity_attachment      numeric(5, 2) check (identity_attachment between 0 and 100),
  psychological_reliance   numeric(5, 2) check (psychological_reliance between 0 and 100),
  disengagement_difficulty numeric(5, 2) check (disengagement_difficulty between 0 and 100),
  functional_impairment    numeric(5, 2) check (functional_impairment between 0 and 100),
  overall_score            numeric(5, 2) check (overall_score between 0 and 100),
  overall_monitoring_level smallint check (overall_monitoring_level between 1 and 5),
  previous_level           smallint check (previous_level between 1 and 5),
  level_change_reason      text not null default '',
  observations             text[] not null default '{}',
  answers_json             jsonb not null,
  created_at               timestamptz not null default now(),
  check (window_start <= window_end)
);
create index st_severity_assessments_user_idx on public.st_severity_assessments (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Goals and reminders
-- ---------------------------------------------------------------------------
create table public.st_goals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_type    text not null check (goal_type in (
    'max_session_minutes', 'max_daily_minutes', 'weekly_minutes', 'weekly_days',
    'non_consumption_days', 'sleep_protection', 'protected_commitment')),
  target_value numeric check (target_value >= 0),
  config       jsonb not null default '{}'::jsonb,
  label        text check (length(label) <= 200),
  start_date   date not null default current_date,
  end_date     date,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date is null or start_date <= end_date)
);
create index st_goals_user_idx on public.st_goals (user_id, active);

create table public.st_reminders (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reminder_type text not null check (reminder_type in (
    'daily_checkin', 'record_session', 'review_limit', 'protect_bedtime', 'weekly_assessment')),
  reminder_time time not null,
  weekdays      smallint[] not null default '{0,1,2,3,4,5,6}',
  label         text check (length(label) <= 80),
  enabled       boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, reminder_type)
);

-- ---------------------------------------------------------------------------
-- AI analyses (only created after explicit consent)
-- ---------------------------------------------------------------------------
create table public.st_ai_analyses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question   text not null check (length(question) <= 1000),
  period     text not null check (length(period) <= 40),
  response   text not null,
  model      text not null,
  created_at timestamptz not null default now()
);
create index st_ai_analyses_user_idx on public.st_ai_analyses (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['st_profiles', 'st_baseline_items', 'st_sessions', 'st_session_outcomes',
    'st_daily_checkins', 'st_urge_events', 'st_intrusive_thoughts', 'st_goals', 'st_reminders']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.st_set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: owner-only access, authenticated role only
-- ---------------------------------------------------------------------------
alter table public.st_profiles enable row level security;
create policy "owner can read"   on public.st_profiles for select to authenticated using ((select auth.uid()) = id);
create policy "owner can insert" on public.st_profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "owner can update" on public.st_profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "owner can delete" on public.st_profiles for delete to authenticated using ((select auth.uid()) = id);
revoke all on public.st_profiles from anon;

do $$
declare t text;
begin
  foreach t in array array['st_baseline_items', 'st_sessions', 'st_daily_checkins', 'st_urge_events',
    'st_intrusive_thoughts', 'st_emotional_assessments', 'st_identity_assessments', 'st_dependency_assessments',
    'st_control_assessments', 'st_functional_impact', 'st_severity_assessments', 'st_goals', 'st_reminders',
    'st_ai_analyses']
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

-- Session outcomes must belong to the user AND point at one of the user's own sessions.
alter table public.st_session_outcomes enable row level security;
create policy "owner can read" on public.st_session_outcomes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "owner can insert" on public.st_session_outcomes for insert to authenticated
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.st_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "owner can update" on public.st_session_outcomes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.st_sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "owner can delete" on public.st_session_outcomes for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.st_session_outcomes from anon;

-- ---------------------------------------------------------------------------
-- Data management functions (run as the calling user, so RLS still applies)
-- ---------------------------------------------------------------------------

-- Deletes every Steady record older than `keep_days` for the calling user.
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
  delete from public.st_sessions              where user_id = uid and session_date    < cutoff;
  delete from public.st_daily_checkins        where user_id = uid and checkin_date    < cutoff;
  delete from public.st_urge_events           where user_id = uid and occurred_at     < cutoff;
  delete from public.st_intrusive_thoughts    where user_id = uid and occurred_at     < cutoff;
  delete from public.st_emotional_assessments where user_id = uid and assessment_date < cutoff;
  delete from public.st_identity_assessments  where user_id = uid and assessment_date < cutoff;
  delete from public.st_dependency_assessments where user_id = uid and assessment_date < cutoff;
  delete from public.st_control_assessments   where user_id = uid and assessment_date < cutoff;
  delete from public.st_functional_impact     where user_id = uid and assessment_date < cutoff;
  delete from public.st_severity_assessments  where user_id = uid and assessment_date < cutoff;
  delete from public.st_ai_analyses           where user_id = uid and created_at      < cutoff;
end;
$$;

-- Deletes all Steady data for the calling user (the login account itself is untouched).
create or replace function public.st_delete_all_my_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  delete from public.st_sessions               where user_id = uid; -- cascades to outcomes
  delete from public.st_daily_checkins         where user_id = uid;
  delete from public.st_urge_events            where user_id = uid;
  delete from public.st_intrusive_thoughts     where user_id = uid;
  delete from public.st_emotional_assessments  where user_id = uid;
  delete from public.st_identity_assessments   where user_id = uid;
  delete from public.st_dependency_assessments where user_id = uid;
  delete from public.st_control_assessments    where user_id = uid;
  delete from public.st_functional_impact      where user_id = uid;
  delete from public.st_severity_assessments   where user_id = uid;
  delete from public.st_goals                  where user_id = uid;
  delete from public.st_reminders              where user_id = uid;
  delete from public.st_ai_analyses            where user_id = uid;
  delete from public.st_baseline_items         where user_id = uid;
  delete from public.st_profiles               where id      = uid;
end;
$$;

revoke all on function public.st_apply_retention(int) from public, anon;
revoke all on function public.st_delete_all_my_data() from public, anon;
grant execute on function public.st_apply_retention(int) to authenticated;
grant execute on function public.st_delete_all_my_data() to authenticated;
