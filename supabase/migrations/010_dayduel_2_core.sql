-- DayDuel 2.0 starts at the next Monday after this migration is applied.
-- Closed version-1 summaries and assigned dares are never rewritten.
create table public.dayduel_rules (
  singleton boolean primary key default true check (singleton),
  scoring_starts_on date not null,
  assignment_hours integer not null default 24 check (assignment_hours between 1 and 168),
  reward_hours integer not null default 24 check (reward_hours between 1 and 168),
  token_cap integer not null default 3 check (token_cap between 1 and 20)
);
insert into public.dayduel_rules(singleton, scoring_starts_on)
values (true, date_trunc('week', now() at time zone 'Asia/Kolkata')::date + 7);
alter table public.dayduel_rules enable row level security;
create policy rules_read on public.dayduel_rules for select to authenticated using (true);
grant select on public.dayduel_rules to authenticated;
alter table public.activities add constraint active_goal_scoring_valid
  check (not is_active or (points_weight>0 and (direction='at_most' or daily_target>0)));

-- Shared statistics require Partner Space on both sides of the active pairing.
-- The function runs as its owner so it can check both profile flags without
-- exposing unrelated profile rows to callers.
create or replace function public.partner_can_view(owner uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select public.is_active_partner(owner)
    and exists(select 1 from public.profiles p where p.id=owner
      and p.share_with_partner and p.partner_space_enabled)
    and exists(select 1 from public.profiles p where p.id=auth.uid()
      and p.partner_space_enabled);
$$;

alter table public.daily_summaries add column base_score integer not null default 0,
  add column reward_points integer not null default 0,
  add column progress_points numeric(6,2) not null default 0,
  add column completion_points numeric(6,2) not null default 0,
  add column perfect_day_bonus integer not null default 0,
  add column scoring_version integer not null default 1,
  add column performance_level text not null default 'legacy',
  add column closed_at timestamptz;
update public.daily_summaries set base_score=points, closed_at=case when is_closed then updated_at else null end;
create or replace function private.sync_legacy_summary_score() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.scoring_version=1 then new.base_score:=new.points; new.reward_points:=0; end if;
  return new;
end $$;
create trigger sync_legacy_summary_score before insert or update on public.daily_summaries
  for each row execute function private.sync_legacy_summary_score();
alter table public.daily_summaries add constraint summaries_score_bounds check (
  base_score between 0 and 100 and reward_points between 0 and 5 and points=base_score+reward_points
);

-- Existing personal cards stay private until their owner shares them.
alter table public.penalty_cards add column shared_with_partner boolean not null default false;
drop policy cards_select on public.penalty_cards;
create policy cards_select on public.penalty_cards for select to authenticated using (
  is_system or created_by=(select auth.uid()) or
  (shared_with_partner and public.partner_can_view(created_by))
);
alter table public.user_penalties add column assignment_source text not null default 'automatic'
  check (assignment_source in ('automatic','partner_pool_selection','partner_choice_token'));

create table public.goal_zero_checkins (
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  checkin_date date not null,
  created_at timestamptz not null default now(),
  primary key(user_id, activity_id, checkin_date)
);
alter table public.goal_zero_checkins enable row level security;
create policy zero_checkins_read on public.goal_zero_checkins for select to authenticated
  using (user_id=(select auth.uid()));
grant select on public.goal_zero_checkins to authenticated;

create table public.performance_rewards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  summary_date date not null,
  status text not null default 'eligible' check (status in ('eligible','claimed','auto_claimed')),
  reward_type text check (reward_type in ('xp','token')),
  claim_deadline timestamptz not null,
  claimed_at timestamptz,
  primary key(user_id,summary_date),
  foreign key(user_id,summary_date) references public.daily_summaries(user_id,summary_date)
);
alter table public.performance_rewards enable row level security;
create policy rewards_own on public.performance_rewards for select to authenticated
  using (user_id=(select auth.uid()));
grant select on public.performance_rewards to authenticated;

create table public.penalty_windows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_date date not null,
  assignment_deadline timestamptz not null,
  status text not null default 'awaiting_partner_assignment' check
    (status in ('awaiting_partner_assignment','partner_assigned','auto_assigned','skipped','cancelled')),
  assignment_source text check (assignment_source in ('partner_pool_selection','partner_choice_token','automatic')),
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz,
  created_at timestamptz not null default now(),
  primary key(user_id,source_date),
  foreign key(user_id,source_date) references public.daily_summaries(user_id,summary_date)
);
create index penalty_windows_due on public.penalty_windows(assignment_deadline)
  where status='awaiting_partner_assignment';
alter table public.penalty_windows enable row level security;
create policy windows_read on public.penalty_windows for select to authenticated using
  (user_id=(select auth.uid()) or public.partner_can_view(user_id));
grant select on public.penalty_windows to authenticated;

create table public.dare_choice_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  earned_date date not null,
  status text not null default 'available' check (status in ('available','reserved','used')),
  created_at timestamptz not null default now(),
  unique(owner_id,earned_date),
  foreign key(owner_id,earned_date) references public.performance_rewards(user_id,summary_date)
);
alter table public.dare_choice_tokens enable row level security;
create policy tokens_own on public.dare_choice_tokens for select to authenticated
  using (owner_id=(select auth.uid()));
grant select on public.dare_choice_tokens to authenticated;

create table public.personal_dare_proposals (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null,
  source_date date not null,
  proposer_id uuid not null references public.profiles(id) on delete cascade,
  token_id uuid not null references public.dare_choice_tokens(id),
  title text not null check (char_length(trim(title)) between 3 and 100),
  description text check (char_length(description) <= 500),
  status text not null default 'pending' check (status in ('pending','accepted','declined','expired')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key(recipient_id,source_date) references public.penalty_windows(user_id,source_date)
);
create unique index one_pending_proposal_per_window on public.personal_dare_proposals(recipient_id,source_date)
  where status='pending';
alter table public.personal_dare_proposals enable row level security;
create policy proposals_read on public.personal_dare_proposals for select to authenticated using
  (recipient_id=(select auth.uid()) or proposer_id=(select auth.uid()));
grant select on public.personal_dare_proposals to authenticated;

-- The legacy functions continue to serve pre-activation dates only.
alter function public.recompute_day(date) rename to recompute_day_v1;
alter function public.close_day(date) rename to close_day_v1;
revoke all on function public.recompute_day_v1(date), public.close_day_v1(date) from public, anon, authenticated;

create or replace function public.recompute_day(p_date date) returns public.daily_summaries
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_start date; v_row public.daily_summaries;
  v_goal public.activities%rowtype; v_value numeric; v_seen boolean; v_progress numeric;
  v_met boolean; v_total_weight numeric; v_progress_sum numeric:=0; v_completion_sum numeric:=0;
  v_progress_points numeric:=0; v_completion_points numeric:=0; v_bonus integer:=0;
  v_total integer:=0; v_met_count integer:=0; v_base integer:=0; v_breakdown jsonb:='[]'::jsonb;
  v_status text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select scoring_starts_on into v_start from public.dayduel_rules where singleton;
  if p_date<v_start then return public.recompute_day_v1(p_date); end if;
  if p_date>public.user_today(uid) then raise exception 'future date'; end if;
  perform 1 from public.profiles where id=uid for update;
  select * into v_row from public.daily_summaries where user_id=uid and summary_date=p_date;
  if found and v_row.is_closed then return v_row; end if;
  if exists(select 1 from public.holidays where user_id=uid and holiday_date=p_date) then
    insert into public.daily_summaries(user_id,summary_date,points,goals_total,goals_met,day_status,
      breakdown,base_score,reward_points,progress_points,completion_points,perfect_day_bonus,
      scoring_version,performance_level,updated_at)
    values(uid,p_date,0,0,0,'holiday','[]'::jsonb,0,0,0,0,0,2,'holiday',now())
    on conflict(user_id,summary_date) do update set points=0,goals_total=0,goals_met=0,
      day_status='holiday',breakdown='[]'::jsonb,base_score=0,reward_points=0,
      progress_points=0,completion_points=0,perfect_day_bonus=0,scoring_version=2,
      performance_level='holiday',updated_at=now() returning * into v_row;
    return v_row;
  end if;
  select coalesce(sum(points_weight),0) into v_total_weight from public.activities
    where user_id=uid and is_active and points_weight>0;
  for v_goal in select * from public.activities where user_id=uid and is_active and points_weight>0
    order by sort_order,name loop
    select coalesce(sum(value),0),count(*)>0 into v_value,v_seen from public.logs
      where user_id=uid and activity_id=v_goal.id and log_date=p_date;
    if v_goal.direction='at_most' then
      v_seen:=v_seen or exists(select 1 from public.goal_zero_checkins
        where user_id=uid and activity_id=v_goal.id and checkin_date=p_date);
      v_progress:=case when v_seen and v_value<=v_goal.daily_target then 1 else 0 end;
    else
      v_progress:=case when not v_seen then 0 when v_goal.daily_target=0 then 1
        else least(v_value/v_goal.daily_target,1) end;
    end if;
    v_met:=v_progress=1;
    v_total:=v_total+1;
    if v_met then v_met_count:=v_met_count+1; v_completion_sum:=v_completion_sum+v_goal.points_weight; end if;
    v_progress_sum:=v_progress_sum+v_goal.points_weight*v_progress;
    v_status:=case when v_goal.direction='at_most' and not v_seen then 'not_started'
      when v_goal.direction='at_most' and v_value>v_goal.daily_target then 'limit_exceeded'
      when v_goal.direction='at_most' then 'currently_within_limit'
      when not v_seen then 'not_started' when v_met then 'completed' else 'in_progress' end;
    v_breakdown:=v_breakdown || jsonb_build_array(jsonb_build_object(
      'activity_id',v_goal.id,'name',v_goal.name,'category',v_goal.category,'unit',v_goal.unit,
      'direction',v_goal.direction,'target',v_goal.daily_target,'value',v_value,'met',v_met,
      'points',round((70*v_goal.points_weight*v_progress+case when v_met then 20*v_goal.points_weight else 0 end)/v_total_weight,2),
      'weight',v_goal.points_weight,'progress_percent',round(100*v_progress,1),
      'status',v_status,'recorded',v_seen));
  end loop;
  if v_total_weight>0 then
    v_progress_points:=round(70*v_progress_sum/v_total_weight,2);
    v_completion_points:=round(20*v_completion_sum/v_total_weight,2);
  end if;
  if v_total>0 and v_met_count=v_total then v_bonus:=10; end if;
  v_base:=least(100,greatest(0,round(v_progress_points+v_completion_points+v_bonus)::integer));
  insert into public.daily_summaries(user_id,summary_date,points,goals_total,goals_met,day_status,
    breakdown,base_score,reward_points,progress_points,completion_points,perfect_day_bonus,
    scoring_version,performance_level,updated_at)
  values(uid,p_date,v_base,v_total,v_met_count,'open',v_breakdown,v_base,0,
    v_progress_points,v_completion_points,v_bonus,2,
    case when v_total=0 then 'no_goals' when v_base=100 then 'excellent'
      when v_base>=85 then 'great' when v_base>=70 then 'good'
      when v_base>=50 then 'keep_improving' else 'missed_targets' end,now())
  on conflict(user_id,summary_date) do update set points=excluded.points,goals_total=excluded.goals_total,
    goals_met=excluded.goals_met,day_status=excluded.day_status,breakdown=excluded.breakdown,
    base_score=excluded.base_score,reward_points=0,progress_points=excluded.progress_points,
    completion_points=excluded.completion_points,perfect_day_bonus=excluded.perfect_day_bonus,
    scoring_version=2,performance_level=excluded.performance_level,updated_at=now()
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.confirm_zero_activity(p_activity_id uuid) returns public.daily_summaries
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_today date;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  v_today:=public.user_today(uid);
  if not exists(select 1 from public.activities where id=p_activity_id and user_id=uid
    and is_active and direction='at_most') then raise exception 'Choose your active limit goal'; end if;
  insert into public.goal_zero_checkins(user_id,activity_id,checkin_date)
    values(uid,p_activity_id,v_today) on conflict do nothing;
  return public.recompute_day(v_today);
end $$;

-- This helper is callable only by owning database functions. Its row lock and the
-- existing user_penalties(user_id,source_date) constraint resolve concurrent jobs.
create or replace function private.process_penalty_window(p_user uuid,p_date date) returns void
language plpgsql security definer set search_path='' as $$
declare v_window public.penalty_windows%rowtype; v_card public.penalty_cards%rowtype;
  v_id uuid; v_due date;
begin
  select * into v_window from public.penalty_windows where user_id=p_user and source_date=p_date for update;
  if not found or v_window.status<>'awaiting_partner_assignment' or v_window.assignment_deadline>now() then return; end if;
  update public.dare_choice_tokens set status='available' where id in (
    select token_id from public.personal_dare_proposals where recipient_id=p_user
      and source_date=p_date and status='pending'
  );
  update public.personal_dare_proposals set status='expired',decided_at=now()
    where recipient_id=p_user and source_date=p_date and status='pending';
  if not exists(select 1 from public.profiles where id=p_user and penalty_enabled) then
    update public.penalty_windows set status='cancelled' where user_id=p_user and source_date=p_date;
    return;
  end if;
  select id into v_id from public.user_penalties where user_id=p_user and source_date=p_date;
  if v_id is not null then
    update public.penalty_windows set status='auto_assigned',assignment_source='automatic',assigned_at=now()
      where user_id=p_user and source_date=p_date;
    return;
  end if;
  select c.* into v_card from public.penalty_cards c where
    (c.is_system or c.created_by=p_user or (c.shared_with_partner and exists(
      select 1 from public.partnerships p where p.status='active' and
      ((p.requester_id=p_user and p.partner_id=c.created_by) or
       (p.partner_id=p_user and p.requester_id=c.created_by)))))
    and not exists(select 1 from public.hidden_penalty_cards h where h.user_id=p_user and h.card_id=c.id)
    order by case when c.is_system then 1 else 0 end,random() limit 1;
  if v_card.id is null then
    update public.penalty_windows set status='skipped' where user_id=p_user and source_date=p_date;
    return;
  end if;
  v_due:=(now() at time zone (select timezone from public.profiles where id=p_user))::date+2;
  insert into public.user_penalties(user_id,source_date,card_id,title,description,due_date,assignment_source)
    values(p_user,p_date,v_card.id,v_card.title,v_card.description,v_due,'automatic')
    on conflict(user_id,source_date) do nothing;
  update public.penalty_windows set status='auto_assigned',assignment_source='automatic',assigned_at=now()
    where user_id=p_user and source_date=p_date;
end $$;
revoke all on function private.process_penalty_window(uuid,date) from public,anon,authenticated;

create or replace function public.close_day(p_date date) returns public.daily_summaries
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_start date; v_row public.daily_summaries%rowtype;
  v_status text; v_partner uuid; v_hours integer; v_reward_hours integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select scoring_starts_on,assignment_hours,reward_hours into v_start,v_hours,v_reward_hours
    from public.dayduel_rules where singleton;
  if p_date<v_start then return public.close_day_v1(p_date); end if;
  if p_date>=public.user_today(uid) then raise exception 'day not finished'; end if;
  v_row:=public.recompute_day(p_date);
  select * into v_row from public.daily_summaries where user_id=uid and summary_date=p_date for update;
  if v_row.is_closed then return v_row; end if;
  v_status:=case when v_row.day_status='holiday' then 'holiday'
    when v_row.goals_total>0 and v_row.goals_met=v_row.goals_total then 'won'
    when v_row.goals_met=0 then 'missed' else 'partial' end;
  if v_status in ('partial','missed') then
    update public.daily_summaries set breakdown=(
      select coalesce(jsonb_agg(case when b->>'status' in ('in_progress','not_started')
        then jsonb_set(b,'{status}','"incomplete"'::jsonb)
        when b->>'status'='currently_within_limit' then jsonb_set(b,'{status}','"completed"'::jsonb)
        else b end),'[]'::jsonb)
      from jsonb_array_elements(v_row.breakdown) b)
      where user_id=uid and summary_date=p_date;
  end if;
  update public.daily_summaries set is_closed=true,day_status=v_status,closed_at=now(),updated_at=now()
    where user_id=uid and summary_date=p_date returning * into v_row;
  if v_status='won' and v_row.base_score=100 and exists(
    select 1 from public.logs where user_id=uid and log_date=p_date union all
    select 1 from public.goal_zero_checkins where user_id=uid and checkin_date=p_date) then
    insert into public.performance_rewards(user_id,summary_date,claim_deadline)
      values(uid,p_date,now()+make_interval(hours=>v_reward_hours)) on conflict do nothing;
  end if;
  if v_status in ('partial','missed') and v_row.goals_total>0 and
    exists(select 1 from public.profiles where id=uid and penalty_enabled) then
    select case when requester_id=uid then partner_id else requester_id end into v_partner
      from public.partnerships where status='active' and (requester_id=uid or partner_id=uid) limit 1;
    if v_partner is not null and (
      not exists(select 1 from public.profiles where id=uid and partner_space_enabled and share_with_partner)
      or not exists(select 1 from public.profiles where id=v_partner and partner_space_enabled)
    ) then v_partner:=null; end if;
    insert into public.penalty_windows(user_id,source_date,assignment_deadline)
      values(uid,p_date,case when v_partner is null then now()
        else now()+make_interval(hours=>v_hours) end) on conflict do nothing;
    if v_partner is null then perform private.process_penalty_window(uid,p_date); end if;
  end if;
  update public.profiles set last_closed_date=greatest(coalesce(last_closed_date,p_date),p_date) where id=uid;
  return v_row;
end $$;

create or replace function public.claim_performance_reward(p_date date,p_type text) returns public.performance_rewards
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_reward public.performance_rewards%rowtype; v_cap integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_type not in ('xp','token') then raise exception 'Choose XP or a token'; end if;
  perform 1 from public.profiles where id=uid for update;
  select * into v_reward from public.performance_rewards where user_id=uid and summary_date=p_date for update;
  if not found or v_reward.status<>'eligible' or v_reward.claim_deadline<=now() then
    raise exception 'Reward is no longer claimable'; end if;
  if p_type='token' then
    select token_cap into v_cap from public.dayduel_rules where singleton;
    if (select count(*) from public.dare_choice_tokens where owner_id=uid and status in ('available','reserved'))>=v_cap then
      raise exception 'Token inventory is full'; end if;
    insert into public.dare_choice_tokens(owner_id,earned_date) values(uid,p_date);
  else
    update public.daily_summaries set reward_points=5,points=base_score+5,updated_at=now()
      where user_id=uid and summary_date=p_date;
  end if;
  update public.performance_rewards set status='claimed',reward_type=p_type,claimed_at=now()
    where user_id=uid and summary_date=p_date returning * into v_reward;
  return v_reward;
end $$;

create or replace function public.assign_partner_dare(p_source_date date,p_card_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_partner uuid; v_window public.penalty_windows%rowtype;
  v_card public.penalty_cards%rowtype; v_due date;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not exists(select 1 from public.profiles where id=uid and partner_space_enabled) then
    raise exception 'Turn on Partner Space first'; end if;
  select case when requester_id=uid then partner_id else requester_id end into v_partner
    from public.partnerships where status='active' and (requester_id=uid or partner_id=uid) limit 1;
  if v_partner is null then raise exception 'No active partner'; end if;
  if not exists(select 1 from public.profiles where id=v_partner and share_with_partner
    and partner_space_enabled and penalty_enabled) then raise exception 'Partner assignment is unavailable'; end if;
  select * into v_window from public.penalty_windows where user_id=v_partner and source_date=p_source_date for update;
  if not found or v_window.status<>'awaiting_partner_assignment' or v_window.assignment_deadline<=now() then
    raise exception 'Assignment window has closed'; end if;
  if exists(select 1 from public.personal_dare_proposals where recipient_id=v_partner
    and source_date=p_source_date and status='pending') then raise exception 'A personal proposal is pending'; end if;
  select * into v_card from public.penalty_cards where id=p_card_id and
    (is_system or (shared_with_partner and created_by in (uid,v_partner))) and
    not exists(select 1 from public.hidden_penalty_cards where user_id=v_partner and card_id=p_card_id);
  if not found then raise exception 'Dare card is unavailable'; end if;
  v_due:=(now() at time zone (select timezone from public.profiles where id=v_partner))::date+2;
  insert into public.user_penalties(user_id,source_date,card_id,title,description,due_date,assigned_by,assignment_source)
    values(v_partner,p_source_date,v_card.id,v_card.title,v_card.description,v_due,uid,'partner_pool_selection');
  update public.penalty_windows set status='partner_assigned',assignment_source='partner_pool_selection',
    assigned_by=uid,assigned_at=now() where user_id=v_partner and source_date=p_source_date;
end $$;

-- Old installed APKs call this RPC. It retains old behavior only for old dates.
alter function public.give_partner_dare(date,uuid) rename to give_partner_dare_v1;
revoke all on function public.give_partner_dare_v1(date,uuid) from public,anon,authenticated;
create or replace function public.give_partner_dare(p_source_date date,p_card_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_source_date<(select scoring_starts_on from public.dayduel_rules where singleton) then
    perform public.give_partner_dare_v1(p_source_date,p_card_id);
  else perform public.assign_partner_dare(p_source_date,p_card_id); end if;
end $$;

create or replace function public.propose_personal_dare(p_source_date date,p_token_id uuid,p_title text,p_description text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_partner uuid; v_window public.penalty_windows%rowtype;
  v_token public.dare_choice_tokens%rowtype; v_id uuid;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if char_length(trim(coalesce(p_title,''))) not between 3 and 100 or char_length(coalesce(p_description,''))>500 then
    raise exception 'Enter a short, respectful dare'; end if;
  if not exists(select 1 from public.profiles where id=uid and partner_space_enabled) then
    raise exception 'Turn on Partner Space first'; end if;
  select case when requester_id=uid then partner_id else requester_id end into v_partner
    from public.partnerships where status='active' and (requester_id=uid or partner_id=uid) limit 1;
  if v_partner is null then raise exception 'No active partner'; end if;
  select * into v_window from public.penalty_windows where user_id=v_partner and source_date=p_source_date for update;
  if not found or v_window.status<>'awaiting_partner_assignment' or v_window.assignment_deadline<=now() then
    raise exception 'Assignment window has closed'; end if;
  if not exists(select 1 from public.profiles where id=v_partner and share_with_partner
    and partner_space_enabled and penalty_enabled) then raise exception 'Partner assignment is unavailable'; end if;
  select * into v_token from public.dare_choice_tokens where id=p_token_id and owner_id=uid for update;
  if not found or v_token.status<>'available' then raise exception 'Token is unavailable'; end if;
  if exists(select 1 from public.personal_dare_proposals where recipient_id=v_partner
    and source_date=p_source_date and status='pending') then raise exception 'A proposal is pending'; end if;
  insert into public.personal_dare_proposals(recipient_id,source_date,proposer_id,token_id,title,description)
    values(v_partner,p_source_date,uid,p_token_id,trim(p_title),nullif(trim(p_description),'')) returning id into v_id;
  update public.dare_choice_tokens set status='reserved' where id=p_token_id;
  return v_id;
end $$;

create or replace function public.respond_personal_dare(p_proposal_id uuid,p_accept boolean) returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_proposal public.personal_dare_proposals%rowtype;
  v_window public.penalty_windows%rowtype; v_due date;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into v_proposal from public.personal_dare_proposals where id=p_proposal_id and recipient_id=uid;
  if not found then raise exception 'Proposal is unavailable'; end if;
  select * into v_window from public.penalty_windows where user_id=uid and source_date=v_proposal.source_date for update;
  if not found or v_window.status<>'awaiting_partner_assignment' or v_window.assignment_deadline<=now() then
    raise exception 'Assignment window has closed'; end if;
  select * into v_proposal from public.personal_dare_proposals where id=p_proposal_id and recipient_id=uid for update;
  if v_proposal.status<>'pending' then raise exception 'Proposal is unavailable'; end if;
  if p_accept then
    if not exists(select 1 from public.partnerships p where p.status='active' and
      ((p.requester_id=uid and p.partner_id=v_proposal.proposer_id) or
       (p.partner_id=uid and p.requester_id=v_proposal.proposer_id)))
      or not exists(select 1 from public.profiles where id=uid and penalty_enabled
        and partner_space_enabled and share_with_partner)
      or not exists(select 1 from public.profiles where id=v_proposal.proposer_id
        and partner_space_enabled) then raise exception 'Partner proposal is unavailable'; end if;
    v_due:=(now() at time zone (select timezone from public.profiles where id=uid))::date+2;
    insert into public.user_penalties(user_id,source_date,title,description,due_date,assigned_by,assignment_source)
      values(uid,v_proposal.source_date,v_proposal.title,v_proposal.description,v_due,
        v_proposal.proposer_id,'partner_choice_token');
    update public.penalty_windows set status='partner_assigned',assignment_source='partner_choice_token',
      assigned_by=v_proposal.proposer_id,assigned_at=now() where user_id=uid and source_date=v_proposal.source_date;
    update public.dare_choice_tokens set status='used' where id=v_proposal.token_id;
  else
    update public.dare_choice_tokens set status='available' where id=v_proposal.token_id;
  end if;
  update public.personal_dare_proposals set status=case when p_accept then 'accepted' else 'declined' end,
    decided_at=now() where id=p_proposal_id;
end $$;

create or replace function private.process_expired_reward(p_user uuid,p_date date) returns void
language plpgsql security definer set search_path='' as $$
declare v_reward public.performance_rewards%rowtype;
begin
  select * into v_reward from public.performance_rewards where user_id=p_user and summary_date=p_date for update;
  if not found or v_reward.status<>'eligible' or v_reward.claim_deadline>now() then return; end if;
  update public.daily_summaries set reward_points=5,points=base_score+5,updated_at=now()
    where user_id=p_user and summary_date=p_date;
  update public.performance_rewards set status='auto_claimed',reward_type='xp',claimed_at=now()
    where user_id=p_user and summary_date=p_date;
end $$;
revoke all on function private.process_expired_reward(uuid,date) from public,anon,authenticated;

create or replace function private.process_expired_dayduel2() returns void
language plpgsql security definer set search_path='' as $$
declare v_reward public.performance_rewards%rowtype; v_window public.penalty_windows%rowtype;
begin
  for v_reward in select * from public.performance_rewards where status='eligible'
    and claim_deadline<=now() order by claim_deadline limit 100 for update skip locked loop
    perform private.process_expired_reward(v_reward.user_id,v_reward.summary_date);
  end loop;
  for v_window in select * from public.penalty_windows where status='awaiting_partner_assignment'
    and assignment_deadline<=now() order by assignment_deadline limit 100 for update skip locked loop
    perform private.process_penalty_window(v_window.user_id,v_window.source_date);
  end loop;
end $$;
revoke all on function private.process_expired_dayduel2() from public,anon,authenticated;

-- A cron job needs to finalize yesterday even if neither device is open.
-- Only post-activation dates are processed. The seven-day cap mirrors the
-- existing app catch-up limit and avoids a backlog of stale penalties.
create or replace function private.process_due_day_closures() returns void
language plpgsql security definer set search_path='' as $$
declare v_profile record; v_today date; v_start date; v_date date; v_previous_claim text;
begin
  select scoring_starts_on into v_start from public.dayduel_rules where singleton;
  v_previous_claim:=current_setting('request.jwt.claim.sub',true);
  for v_profile in select id,last_closed_date from public.profiles loop
    begin
      v_today:=public.user_today(v_profile.id);
      for v_date in select d::date from generate_series(
        greatest(coalesce(v_profile.last_closed_date,v_today-8)+1,v_start,v_today-7),
        v_today-1,interval '1 day') d loop
        perform set_config('request.jwt.claim.sub',v_profile.id::text,true);
        perform public.close_day(v_date);
      end loop;
    exception when others then
      raise warning 'DayDuel close failed for profile %: %',v_profile.id,sqlerrm;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub',coalesce(v_previous_claim,''),true);
end $$;
revoke all on function private.process_due_day_closures() from public,anon,authenticated;

create or replace function private.process_dayduel2_tick() returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.process_due_day_closures();
  perform private.process_expired_dayduel2();
end $$;
revoke all on function private.process_dayduel2_tick() from public,anon,authenticated;

create or replace function public.reconcile_my_dayduel2() returns void
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_date date;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  for v_date in select summary_date from public.performance_rewards where user_id=uid
    and status='eligible' and claim_deadline<=now() loop
    perform private.process_expired_reward(uid,v_date);
  end loop;
  for v_date in select source_date from public.penalty_windows where user_id=uid
    and status='awaiting_partner_assignment' and assignment_deadline<=now() loop
    perform private.process_penalty_window(uid,v_date);
  end loop;
end $$;

revoke all on function public.recompute_day(date),public.close_day(date),
  public.confirm_zero_activity(uuid),public.claim_performance_reward(date,text),
  public.assign_partner_dare(date,uuid),public.give_partner_dare(date,uuid),
  public.propose_personal_dare(date,uuid,text,text),public.respond_personal_dare(uuid,boolean),
  public.reconcile_my_dayduel2() from public,anon;
grant execute on function public.recompute_day(date),public.close_day(date),
  public.confirm_zero_activity(uuid),public.claim_performance_reward(date,text),
  public.assign_partner_dare(date,uuid),public.give_partner_dare(date,uuid),
  public.propose_personal_dare(date,uuid,text,text),public.respond_personal_dare(uuid,boolean),
  public.reconcile_my_dayduel2() to authenticated;

-- Realtime remains subject to RLS. The app invalidates authorized query keys.
alter publication supabase_realtime add table public.performance_rewards,public.penalty_windows,
  public.personal_dare_proposals,public.penalty_cards;
