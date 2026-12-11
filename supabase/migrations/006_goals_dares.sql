-- More goal categories, two monthly edits per time goal, and partner-chosen dares.
alter table public.activities drop constraint activities_category_check;
alter table public.activities add constraint activities_category_check check (category in (
  'study','exercise','food','gaming','extracurricular',
  'health','work','reading','mindfulness','sleep','creative','chores','social'
));

create table public.goal_time_changes (
  id bigint generated always as identity primary key,
  activity_id uuid not null references public.activities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  changed_at timestamptz not null default now(),
  old_target numeric not null,
  new_target numeric not null,
  old_unit text not null,
  new_unit text not null
);
create index goal_time_changes_month_idx on public.goal_time_changes(activity_id, changed_at);
alter table public.goal_time_changes enable row level security;
create policy goal_time_changes_select on public.goal_time_changes for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.goal_time_changes to authenticated;

create or replace function public.time_goal_changes_used(p_activity_id uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_timezone text; v_month timestamp; v_count integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select p.timezone into v_timezone from public.activities a
    join public.profiles p on p.id = a.user_id
    where a.id = p_activity_id and a.user_id = uid;
  if not found then raise exception 'Goal not found'; end if;
  v_month := date_trunc('month', now() at time zone v_timezone);
  select count(*) into v_count from public.goal_time_changes c
    where c.activity_id = p_activity_id
      and c.changed_at >= (v_month at time zone v_timezone)
      and c.changed_at < ((v_month + interval '1 month') at time zone v_timezone);
  return v_count;
end $$;

create or replace function public.guard_time_goal_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_timezone text; v_month timestamp; v_count integer;
begin
  if (old.unit = 'minutes' or new.unit = 'minutes') and
    (new.unit is distinct from old.unit or new.daily_target is distinct from old.daily_target) then
    perform pg_advisory_xact_lock(hashtextextended(new.id::text, 4));
    select timezone into v_timezone from public.profiles where id = new.user_id;
    v_month := date_trunc('month', now() at time zone v_timezone);
    select count(*) into v_count from public.goal_time_changes c
      where c.activity_id = new.id
        and c.changed_at >= (v_month at time zone v_timezone)
        and c.changed_at < ((v_month + interval '1 month') at time zone v_timezone);
    if v_count >= 2 then raise exception 'This time goal can only be changed twice per month'; end if;
    insert into public.goal_time_changes(activity_id,user_id,old_target,new_target,old_unit,new_unit)
      values(new.id,new.user_id,old.daily_target,new.daily_target,old.unit,new.unit);
  end if;
  return new;
end $$;
create trigger activities_time_goal_limit before update on public.activities
  for each row execute function public.guard_time_goal_changes();

alter table public.user_penalties add column assigned_by uuid references public.profiles(id) on delete set null;

create or replace function public.give_partner_dare(p_source_date date, p_card_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_partner uuid; v_summary public.daily_summaries;
  v_penalty public.user_penalties; v_card public.penalty_cards;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_source_date is null or p_card_id is null then raise exception 'Choose a missed day and a dare'; end if;
  if not exists(select 1 from public.profiles where id = uid and partner_space_enabled) then
    raise exception 'Turn on Partner Space first';
  end if;
  select case when requester_id = uid then partner_id else requester_id end into v_partner
    from public.partnerships where status = 'active'
      and (requester_id = uid or partner_id = uid) limit 1;
  if v_partner is null then raise exception 'Pair with a partner first'; end if;
  if not exists(select 1 from public.profiles where id = v_partner
    and share_with_partner and partner_space_enabled and penalty_enabled) then
    raise exception 'Your partner is not sharing dares';
  end if;
  select * into v_summary from public.daily_summaries
    where user_id = v_partner and summary_date = p_source_date;
  if not found or not v_summary.is_closed or v_summary.day_status not in ('partial','missed') then
    raise exception 'Choose a closed day your partner missed';
  end if;
  select * into v_penalty from public.user_penalties
    where user_id = v_partner and source_date = p_source_date for update;
  if not found or v_penalty.status <> 'pending' or v_penalty.assigned_by is not null then
    raise exception 'This day has no replaceable dare';
  end if;
  select * into v_card from public.penalty_cards where id = p_card_id
    and (is_system or created_by = uid or created_by = v_partner);
  if not found then raise exception 'Dare card is unavailable'; end if;
  update public.user_penalties set card_id = v_card.id, title = v_card.title,
    description = v_card.description, assigned_by = uid where id = v_penalty.id;
end $$;

revoke all on function public.time_goal_changes_used(uuid),
  public.give_partner_dare(date,uuid) from public, anon;
grant execute on function public.time_goal_changes_used(uuid),
  public.give_partner_dare(date,uuid) to authenticated;
