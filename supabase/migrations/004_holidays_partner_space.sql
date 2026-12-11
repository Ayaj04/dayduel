alter table public.profiles add column partner_space_enabled boolean not null default true;

create table public.holidays (
  user_id uuid not null references public.profiles(id) on delete cascade,
  holiday_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, holiday_date)
);
create index holidays_user_month_idx on public.holidays(user_id, holiday_date);
alter table public.holidays enable row level security;
create policy holidays_select on public.holidays for select to authenticated using (user_id = (select auth.uid()));
grant select on public.holidays to authenticated;

alter table public.daily_summaries drop constraint daily_summaries_day_status_check;
alter table public.daily_summaries add constraint daily_summaries_day_status_check
  check (day_status in ('open','won','partial','missed','holiday'));

create or replace function public.schedule_holiday(p_date date) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_today date; v_count integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_date is null then raise exception 'Choose a date'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 2));
  v_today := public.user_today(uid);
  if p_date <= v_today then raise exception 'Holidays must be declared at least one day early'; end if;
  if exists (select 1 from public.holidays where user_id = uid and holiday_date = p_date) then return; end if;
  select count(*) into v_count from public.holidays
    where user_id = uid and holiday_date >= date_trunc('month', p_date)::date
      and holiday_date < (date_trunc('month', p_date) + interval '1 month')::date;
  if v_count >= 3 then raise exception 'Only 3 holidays are allowed in a month'; end if;
  insert into public.holidays(user_id, holiday_date) values (uid, p_date);
end $$;

create or replace function public.cancel_holiday(p_date date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_date <= public.user_today(auth.uid()) then raise exception 'Started holidays cannot be cancelled'; end if;
  delete from public.holidays where user_id = auth.uid() and holiday_date = p_date;
end $$;

create or replace function public.recompute_day(p_date date) returns public.daily_summaries
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_has_logs boolean; v_breakdown jsonb;
  v_total int; v_met int; v_points int; v_row public.daily_summaries;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_date > public.user_today(uid) then raise exception 'future date'; end if;
  select * into v_row from public.daily_summaries where user_id = uid and summary_date = p_date;
  if found and v_row.is_closed then return v_row; end if;
  if exists (select 1 from public.holidays where user_id = uid and holiday_date = p_date) then
    insert into public.daily_summaries(user_id, summary_date, points, goals_total, goals_met, day_status, is_closed, breakdown)
      values (uid, p_date, 0, 0, 0, 'holiday', false, '[]'::jsonb)
      on conflict (user_id, summary_date) do update set points = 0, goals_total = 0, goals_met = 0,
        day_status = 'holiday', breakdown = '[]'::jsonb, updated_at = now()
      returning * into v_row;
    return v_row;
  end if;
  select exists(select 1 from public.logs where user_id = uid and log_date = p_date) into v_has_logs;
  with prog as (
    select a.id, a.name, a.category, a.unit, a.direction, a.daily_target, a.points_weight, a.sort_order,
      coalesce((select sum(l.value) from public.logs l where l.activity_id = a.id and l.log_date = p_date), 0) as val
    from public.activities a where a.user_id = uid and a.is_active
  ), scored as (
    select *, case when not v_has_logs then false when direction = 'at_least' then val >= daily_target else val <= daily_target end as met,
      case when not v_has_logs then 0 when direction = 'at_most' then (case when val <= daily_target then points_weight else 0 end)
        when daily_target = 0 then points_weight else round(points_weight * least(val / daily_target, 1))::int end as pts
    from prog
  )
  select coalesce(jsonb_agg(jsonb_build_object('activity_id', id, 'name', name, 'category', category,
      'unit', unit, 'direction', direction, 'target', daily_target, 'value', val, 'met', met, 'points', pts)
      order by sort_order, name), '[]'::jsonb), count(*)::int, (count(*) filter(where met))::int, coalesce(sum(pts), 0)::int
    into v_breakdown, v_total, v_met, v_points from scored;
  if v_total > 0 and v_met = v_total then v_points := v_points + 20; end if;
  insert into public.daily_summaries(user_id, summary_date, points, goals_total, goals_met, day_status, is_closed, breakdown, updated_at)
    values(uid, p_date, v_points, v_total, v_met, 'open', false, v_breakdown, now())
    on conflict (user_id, summary_date) do update set points = excluded.points, goals_total = excluded.goals_total,
      goals_met = excluded.goals_met, day_status = 'open', breakdown = excluded.breakdown, updated_at = now()
    returning * into v_row;
  return v_row;
end $$;

create or replace function public.close_day(p_date date) returns public.daily_summaries
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_row public.daily_summaries; v_status text;
  v_pen boolean; v_card uuid; v_title text; v_desc text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_date >= public.user_today(uid) then raise exception 'day not finished'; end if;
  v_row := public.recompute_day(p_date);
  if v_row.is_closed then return v_row; end if;
  v_status := case when v_row.day_status = 'holiday' then 'holiday'
    when v_row.goals_total > 0 and v_row.goals_met = v_row.goals_total then 'won'
    when v_row.goals_met = 0 then 'missed' else 'partial' end;
  update public.daily_summaries set is_closed = true, day_status = v_status, updated_at = now()
    where user_id = uid and summary_date = p_date returning * into v_row;
  select penalty_enabled into v_pen from public.profiles where id = uid;
  if v_pen and v_status not in ('won','holiday') and v_row.goals_total > 0 then
    select c.id, c.title, c.description into v_card, v_title, v_desc from public.penalty_cards c
      where c.is_system or c.created_by = uid or public.is_active_partner(c.created_by)
      order by random() limit 1;
    if v_card is not null then
      insert into public.user_penalties(user_id, card_id, title, description, source_date, due_date)
        values(uid, v_card, v_title, v_desc, p_date, public.user_today(uid) + 2)
        on conflict (user_id, source_date) do nothing;
    end if;
  end if;
  update public.profiles set last_closed_date = greatest(coalesce(last_closed_date, p_date), p_date) where id = uid;
  return v_row;
end $$;

create or replace function public.guard_today_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_date date;
begin
  if TG_OP = 'DELETE' then v_user := old.user_id; v_date := old.log_date;
  else v_user := new.user_id; v_date := new.log_date; end if;
  if v_date <> public.user_today(v_user) then raise exception 'Only today can be logged or changed'; end if;
  if exists(select 1 from public.holidays where user_id = v_user and holiday_date = v_date) then
    raise exception 'Today is a holiday; goals are paused';
  end if;
  if TG_OP = 'UPDATE' then raise exception 'Delete a log and add a new one instead'; end if;
  if TG_OP = 'INSERT' and not exists(select 1 from public.activities where id = new.activity_id and user_id = v_user and is_active) then
    raise exception 'Goal is archived or unavailable';
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end $$;

revoke all on function public.schedule_holiday(date), public.cancel_holiday(date) from public, anon;
grant execute on function public.schedule_holiday(date), public.cancel_holiday(date) to authenticated;
