-- Apply AFTER 001_blueprint.sql. Corrections needed to enforce the locked rules.
-- Serialize mutations per account; preserve the original scoring formula and RLS.
create or replace function public.guard_activity_budget() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_budget integer;
begin
  if TG_OP = 'DELETE' then raise exception 'Archive goals instead of deleting them'; end if;
  if TG_OP = 'UPDATE' and new.user_id <> old.user_id then raise exception 'Cannot move a goal'; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 1));
  if new.is_active then
    select coalesce(sum(points_weight), 0) into v_budget from activities
      where user_id = new.user_id and is_active and id <> new.id;
    if v_budget + new.points_weight > 80 then raise exception 'Active goal weights must total at most 80'; end if;
  end if;
  if new.unit = 'boolean' and new.daily_target <> 1 then raise exception 'Boolean target must be 1'; end if;
  return new;
end $$;
create trigger activities_budget before insert or update or delete on public.activities
for each row execute function public.guard_activity_budget();

create or replace function public.guard_today_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_date date;
begin
  if TG_OP = 'DELETE' then v_user := old.user_id; v_date := old.log_date;
  else v_user := new.user_id; v_date := new.log_date; end if;
  if v_date <> public.user_today(v_user) then raise exception 'Only today can be logged or changed'; end if;
  if TG_OP = 'UPDATE' then raise exception 'Delete a log and add a new one instead'; end if;
  if TG_OP = 'INSERT' and not exists (select 1 from activities where id = new.activity_id and user_id = v_user and is_active) then
    raise exception 'Goal is archived or unavailable';
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger logs_today before insert or update or delete on public.logs
for each row execute function public.guard_today_log();

-- Friendly app, but concurrent invites must still maintain one partnership.
-- One global transaction lock is deliberately simple for a two-person workload.
create or replace function public.create_invite() returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_code text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  perform pg_advisory_xact_lock(742813);
  if exists (select 1 from partnerships where status = 'active' and (requester_id = uid or partner_id = uid)) then raise exception 'already partnered'; end if;
  update partnerships set status = 'ended', ended_at = now() where requester_id = uid and status = 'pending';
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from partnerships where invite_code = v_code);
  end loop;
  insert into partnerships(requester_id, invite_code) values(uid, v_code);
  return v_code;
end $$;

create or replace function public.redeem_invite(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_id uuid; v_req uuid;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  perform pg_advisory_xact_lock(742813);
  select id, requester_id into v_id, v_req from partnerships
    where invite_code = upper(trim(p_code)) and status = 'pending' limit 1 for update;
  if v_id is null then raise exception 'invalid or already used code'; end if;
  if v_req = uid then raise exception 'cannot redeem own code'; end if;
  if exists(select 1 from partnerships where status = 'active' and
    (requester_id in (uid, v_req) or partner_id in (uid, v_req))) then raise exception 'already partnered'; end if;
  update partnerships set status = 'ended', ended_at = now() where requester_id = uid and status = 'pending';
  update partnerships set partner_id = uid, status = 'active' where id = v_id;
end $$;

create or replace function public.end_partnership() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  perform pg_advisory_xact_lock(742813);
  update partnerships set status = 'ended', ended_at = now()
    where status in ('pending','active') and (requester_id = auth.uid() or partner_id = auth.uid());
end $$;

-- Profile + four default goals are committed together, so retrying onboarding is safe.
create or replace function public.complete_onboarding(
  p_username text, p_display_name text, p_emoji text, p_timezone text, p_targets numeric[]
) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if array_length(p_targets, 1) is distinct from 4 or exists(select 1 from unnest(p_targets) v where v is null or v < 0 or v > 100000) then raise exception 'Four valid targets are required'; end if;
  if not exists(select 1 from pg_timezone_names where name = p_timezone) then raise exception 'Unknown timezone'; end if;
  if length(trim(p_display_name)) not between 1 and 40 then raise exception 'Display name must be 1–40 characters'; end if;
  insert into profiles(id, username, display_name, avatar_emoji, timezone, last_closed_date)
    values(uid, p_username, trim(p_display_name), p_emoji, p_timezone, (now() at time zone p_timezone)::date - 1);
  insert into activities(user_id, name, category, unit, direction, daily_target, points_weight, sort_order) values
    (uid, 'Study', 'study', 'minutes', 'at_least', p_targets[1], 30, 0),
    (uid, 'Exercise', 'exercise', 'minutes', 'at_least', p_targets[2], 20, 1),
    (uid, 'Healthy meals', 'food', 'count', 'at_least', p_targets[3], 20, 2),
    (uid, 'Gaming', 'gaming', 'minutes', 'at_most', p_targets[4], 10, 3);
end $$;
revoke all on function public.complete_onboarding(text,text,text,text,numeric[]) from public, anon;
grant execute on function public.complete_onboarding(text,text,text,text,numeric[]) to authenticated;
revoke all on function public.guard_activity_budget(), public.guard_today_log() from public, anon, authenticated;

create index activities_user_idx on public.activities(user_id);
create index logs_activity_date_idx on public.logs(activity_id, log_date);
create index penalties_user_status_idx on public.user_penalties(user_id, status);
create index cards_creator_idx on public.penalty_cards(created_by);
