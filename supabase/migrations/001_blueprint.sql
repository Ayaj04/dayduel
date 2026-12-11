-- TABLES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null,
  avatar_emoji text not null default '🔥',
  timezone text not null default 'Asia/Kolkata',
  share_with_partner boolean not null default false,
  penalty_enabled boolean not null default true,
  last_closed_date date,
  created_at timestamptz not null default now()
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  category text not null check (category in ('study','exercise','food','gaming','extracurricular')),
  unit text not null check (unit in ('minutes','count','boolean')),
  direction text not null default 'at_least' check (direction in ('at_least','at_most')),
  daily_target numeric not null check (daily_target >= 0),
  points_weight int not null default 10 check (points_weight between 0 and 100),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  log_date date not null,
  value numeric not null check (value > 0),
  note text,
  source text not null default 'manual' check (source in ('manual','timer')),
  created_at timestamptz not null default now()
);
create index logs_user_date_idx on public.logs (user_id, log_date);

create table public.partnerships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid references public.profiles(id) on delete cascade,
  invite_code text not null unique,
  status text not null default 'pending' check (status in ('pending','active','ended')),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (partner_id is null or partner_id <> requester_id)
);
create unique index one_open_partnership_per_requester on public.partnerships (requester_id) where status in ('pending','active');
create unique index one_active_partnership_per_partner on public.partnerships (partner_id) where status = 'active';

create table public.daily_summaries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  summary_date date not null,
  points int not null default 0,
  goals_total int not null default 0,
  goals_met int not null default 0,
  day_status text not null default 'open' check (day_status in ('open','won','partial','missed')),
  is_closed boolean not null default false,
  breakdown jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, summary_date)
);

create table public.penalty_cards (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  category text not null default 'fun' check (category in ('fitness','study','fun','social')),
  is_system boolean not null default false,
  created_by uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((is_system and created_by is null) or (not is_system and created_by is not null))
);

create table public.user_penalties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid references public.penalty_cards(id) on delete set null,
  title text not null,
  description text,
  source_date date not null,
  due_date date not null,
  status text not null default 'pending' check (status in ('pending','done')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, source_date)
);

-- HELPER FUNCTIONS
create or replace function public.user_today(uid uuid) returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from profiles where id = uid), 'Asia/Kolkata'))::date;
$$;

create or replace function public.is_active_partner(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from partnerships p
    where p.status = 'active'
      and ((p.requester_id = auth.uid() and p.partner_id = other)
        or (p.partner_id = auth.uid() and p.requester_id = other))
  );
$$;

create or replace function public.partner_can_view(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_partner(owner)
     and exists (select 1 from profiles where id = owner and share_with_partner);
$$;

-- PARTNERSHIP RPCs
create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_code text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from partnerships where status = 'active' and (requester_id = uid or partner_id = uid)) then
    raise exception 'already partnered';
  end if;
  update partnerships set status = 'ended', ended_at = now() where requester_id = uid and status = 'pending';
  v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  insert into partnerships (requester_id, invite_code) values (uid, v_code);
  return v_code;
end $$;

create or replace function public.redeem_invite(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_id uuid; v_req uuid;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from partnerships where status = 'active' and (requester_id = uid or partner_id = uid)) then
    raise exception 'already partnered';
  end if;
  select id, requester_id into v_id, v_req from partnerships
   where invite_code = upper(trim(p_code)) and status = 'pending' limit 1;
  if v_id is null then raise exception 'invalid code'; end if;
  if v_req = uid then raise exception 'cannot redeem own code'; end if;
  update partnerships set status = 'ended', ended_at = now() where requester_id = uid and status = 'pending';
  update partnerships set partner_id = uid, status = 'active' where id = v_id;
end $$;

create or replace function public.end_partnership() returns void
language plpgsql security definer set search_path = public as $$
begin
  update partnerships set status = 'ended', ended_at = now()
   where status in ('pending','active') and (requester_id = auth.uid() or partner_id = auth.uid());
end $$;

-- SCORING RPCs
create or replace function public.recompute_day(p_date date) returns public.daily_summaries
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  v_has_logs boolean; v_breakdown jsonb; v_total int; v_met int; v_points int;
  v_row public.daily_summaries;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_date > public.user_today(uid) then raise exception 'future date'; end if;
  select * into v_row from daily_summaries where user_id = uid and summary_date = p_date;
  if found and v_row.is_closed then return v_row; end if;
  select exists (select 1 from logs where user_id = uid and log_date = p_date) into v_has_logs;
  with prog as (
    select a.id, a.name, a.category, a.unit, a.direction, a.daily_target, a.points_weight, a.sort_order,
           coalesce((select sum(l.value) from logs l where l.activity_id = a.id and l.log_date = p_date), 0) as val
    from activities a where a.user_id = uid and a.is_active
  ), scored as (
    select *,
      case when not v_has_logs then false
           when direction = 'at_least' then val >= daily_target
           else val <= daily_target end as met,
      case when not v_has_logs then 0
           when direction = 'at_most' then (case when val <= daily_target then points_weight else 0 end)
           when daily_target = 0 then points_weight
           else round(points_weight * least(val / daily_target, 1))::int end as pts
    from prog
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'activity_id', id, 'name', name, 'category', category, 'unit', unit,
           'direction', direction, 'target', daily_target, 'value', val, 'met', met, 'points', pts
         ) order by sort_order, name), '[]'::jsonb),
         count(*)::int, (count(*) filter (where met))::int, coalesce(sum(pts), 0)::int
  into v_breakdown, v_total, v_met, v_points from scored;
  if v_total > 0 and v_met = v_total then v_points := v_points + 20; end if;
  insert into daily_summaries (user_id, summary_date, points, goals_total, goals_met, day_status, is_closed, breakdown, updated_at)
  values (uid, p_date, v_points, v_total, v_met, 'open', false, v_breakdown, now())
  on conflict (user_id, summary_date) do update
    set points = excluded.points, goals_total = excluded.goals_total, goals_met = excluded.goals_met,
        breakdown = excluded.breakdown, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.close_day(p_date date) returns public.daily_summaries
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); v_row public.daily_summaries; v_status text;
  v_pen boolean; v_card uuid; v_title text; v_desc text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_date >= public.user_today(uid) then raise exception 'day not finished'; end if;
  v_row := public.recompute_day(p_date);
  if v_row.is_closed then return v_row; end if;
  v_status := case when v_row.goals_total > 0 and v_row.goals_met = v_row.goals_total then 'won'
                   when v_row.goals_met = 0 then 'missed' else 'partial' end;
  update daily_summaries set is_closed = true, day_status = v_status, updated_at = now()
   where user_id = uid and summary_date = p_date returning * into v_row;
  select penalty_enabled into v_pen from profiles where id = uid;
  if v_pen and v_status <> 'won' and v_row.goals_total > 0 then
    select c.id, c.title, c.description into v_card, v_title, v_desc
      from penalty_cards c
     where c.is_system or c.created_by = uid or public.is_active_partner(c.created_by)
     order by random() limit 1;
    if v_card is not null then
      insert into user_penalties (user_id, card_id, title, description, source_date, due_date)
      values (uid, v_card, v_title, v_desc, p_date, public.user_today(uid) + 2)
      on conflict (user_id, source_date) do nothing;
    end if;
  end if;
  update profiles set last_closed_date = greatest(coalesce(last_closed_date, p_date), p_date) where id = uid;
  return v_row;
end $$;

revoke all on function public.user_today(uuid), public.is_active_partner(uuid), public.partner_can_view(uuid),
  public.create_invite(), public.redeem_invite(text), public.end_partnership(),
  public.recompute_day(date), public.close_day(date) from public, anon;
grant execute on function public.user_today(uuid), public.is_active_partner(uuid), public.partner_can_view(uuid),
  public.create_invite(), public.redeem_invite(text), public.end_partnership(),
  public.recompute_day(date), public.close_day(date) to authenticated;

-- ROW LEVEL SECURITY
alter table public.profiles enable row level security;
alter table public.activities enable row level security;
alter table public.logs enable row level security;
alter table public.partnerships enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.penalty_cards enable row level security;
alter table public.user_penalties enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_active_partner(id));
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy activities_own on public.activities for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy logs_own on public.logs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid())));

create policy partnerships_select on public.partnerships for select to authenticated
  using (requester_id = (select auth.uid()) or partner_id = (select auth.uid()));

create policy summaries_select on public.daily_summaries for select to authenticated
  using (user_id = (select auth.uid()) or public.partner_can_view(user_id));

create policy cards_select on public.penalty_cards for select to authenticated
  using (is_system or created_by = (select auth.uid()) or public.is_active_partner(created_by));
create policy cards_insert on public.penalty_cards for insert to authenticated
  with check (not is_system and created_by = (select auth.uid()));
create policy cards_update on public.penalty_cards for update to authenticated
  using (not is_system and created_by = (select auth.uid())) with check (not is_system and created_by = (select auth.uid()));
create policy cards_delete on public.penalty_cards for delete to authenticated
  using (not is_system and created_by = (select auth.uid()));

create policy penalties_select on public.user_penalties for select to authenticated
  using (user_id = (select auth.uid()) or public.partner_can_view(user_id));
create policy penalties_update on public.user_penalties for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- REALTIME
alter publication supabase_realtime add table public.daily_summaries, public.user_penalties, public.partnerships, public.profiles;

-- SEED SYSTEM DARES
insert into public.penalty_cards (title, description, category, is_system) values
 ('20 extra push-ups', 'Do them today before sleeping.', 'fitness', true),
 ('1-minute plank', 'Hold it and send proof to your partner.', 'fitness', true),
 ('30 squats', 'No cheating, full depth.', 'fitness', true),
 ('20-minute walk', 'Phone in pocket, no scrolling.', 'fitness', true),
 ('+30 minutes study tomorrow', 'Add it on top of tomorrow goal.', 'study', true),
 ('Write a 5-line summary', 'Summarise what you studied last, in your own words.', 'study', true),
 ('Solve 5 practice questions', 'Pick any subject you are weak in.', 'study', true),
 ('No gaming for a full day', 'Uninstall-level discipline.', 'fun', true),
 ('No social media for 3 hours', 'Screen time proof please.', 'fun', true),
 ('Voice note song', 'Sing one song and send it to your partner.', 'fun', true),
 ('Wake up 30 minutes earlier', 'Tomorrow morning, alarm set before you sleep.', 'fun', true),
 ('Chai treat', 'Buy your partner a chai or coffee.', 'social', true),
 ('Favour of their choice', 'Do one reasonable favour your partner picks.', 'social', true),
 ('Funny selfie', 'Send your partner the silliest selfie you can.', 'social', true);
