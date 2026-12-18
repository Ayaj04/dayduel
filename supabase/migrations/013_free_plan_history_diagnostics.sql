-- DayDuel Free Plan: compact history statistics and restricted failure diagnostics.
-- Apply after 012. This migration does not alter scoring or existing records.

create or replace function public.history_overview(p_today date) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
  uid uuid := auth.uid();
  item record;
  previous_date date;
  expected_date date;
  run_length integer := 0;
  best_length integer := 0;
  current_length integer := 0;
  excellent_days integer := 0;
  bonus_xp integer := 0;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_today is null then raise exception 'date required'; end if;
  for item in
    select summary_date, day_status, goals_total, goals_met, is_closed,
      scoring_version, base_score, reward_points
    from public.daily_summaries
    where user_id=uid
    order by summary_date
  loop
    if item.is_closed and item.scoring_version=2 and item.base_score=100 then
      excellent_days := excellent_days+1;
    end if;
    bonus_xp := bonus_xp+coalesce(item.reward_points,0);
    if item.day_status='holiday' then
      previous_date := item.summary_date;
      continue;
    end if;
    if item.day_status='won' or
      (item.day_status='open' and item.goals_total>0 and item.goals_met=item.goals_total) then
      if previous_date is not null and previous_date+1=item.summary_date then
        run_length := run_length+1;
      else
        run_length := 1;
      end if;
      best_length := greatest(best_length,run_length);
    else
      run_length := 0;
    end if;
    previous_date := item.summary_date;
  end loop;
  if exists (
    select 1 from public.daily_summaries
    where user_id=uid and summary_date=p_today and goals_total>0 and goals_met=goals_total
  ) then
    current_length := 1;
  end if;
  expected_date := p_today-1;
  for item in
    select summary_date, day_status from public.daily_summaries
    where user_id=uid and summary_date<p_today
    order by summary_date desc
  loop
    exit when item.summary_date<>expected_date;
    expected_date := expected_date-1;
    if item.day_status='holiday' then continue; end if;
    exit when item.day_status<>'won';
    current_length := current_length+1;
  end loop;
  return jsonb_build_object(
    'current_streak',current_length,
    'best_streak',best_length,
    'excellent_days',excellent_days,
    'bonus_xp',bonus_xp
  );
end $$;
revoke all on function public.history_overview(date) from public,anon;
grant execute on function public.history_overview(date) to authenticated;

create table public.diagnostic_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_date date not null default (now() at time zone 'UTC')::date,
  module text not null,
  operation text not null,
  error_code text not null,
  severity text not null check (severity in ('warning','error')),
  app_version text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  occurrence_count integer not null default 1 check (occurrence_count between 1 and 1000000),
  unique (user_id,event_date,module,operation,error_code,severity,app_version)
);
create index diagnostic_events_retention_idx on public.diagnostic_events(last_seen_at);
alter table public.diagnostic_events enable row level security;
revoke all on public.diagnostic_events from public,anon,authenticated;

create or replace function public.report_diagnostic(
  p_module text,p_operation text,p_error_code text,p_severity text,p_app_version text
) returns void
language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  event_day date := (now() at time zone 'UTC')::date;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_module !~ '^[a-z0-9_]{1,40}$' or p_operation !~ '^[a-z0-9_]{1,40}$'
     or p_error_code !~ '^[A-Za-z0-9_-]{1,40}$'
     or p_severity not in ('warning','error')
     or p_app_version !~ '^[A-Za-z0-9._-]{1,20}$' then
    raise exception 'invalid diagnostic fields';
  end if;
  if (select coalesce(sum(occurrence_count),0) from public.diagnostic_events
      where user_id=uid and event_date=event_day) >= 100 then
    return;
  end if;
  if exists (
    select 1 from public.diagnostic_events
    where user_id=uid and event_date=event_day
      and module=p_module and operation=p_operation and error_code=p_error_code
      and severity=p_severity and app_version=p_app_version
      and last_seen_at > now()-interval '15 minutes'
  ) then
    return;
  end if;
  if (select count(*) from public.diagnostic_events
      where user_id=uid and event_date=event_day) >= 20
    and not exists (
      select 1 from public.diagnostic_events
      where user_id=uid and event_date=event_day
        and module=p_module and operation=p_operation and error_code=p_error_code
        and severity=p_severity and app_version=p_app_version
    ) then
    return;
  end if;
  insert into public.diagnostic_events(
    user_id,event_date,module,operation,error_code,severity,app_version
  ) values (
    uid,event_day,p_module,p_operation,p_error_code,p_severity,p_app_version
  )
  on conflict (user_id,event_date,module,operation,error_code,severity,app_version)
  do update set
    last_seen_at=now(),
    occurrence_count=least(public.diagnostic_events.occurrence_count+1,1000000);
end $$;
revoke all on function public.report_diagnostic(text,text,text,text,text) from public,anon;
grant execute on function public.report_diagnostic(text,text,text,text,text) to authenticated;
