-- Detailed partner activity is a separate, explicit opt-in. Existing notes stay private.
alter table public.profiles
  add column share_activity_details boolean not null default false;

alter table public.logs
  add column partner_description text
  constraint partner_description_length check (char_length(partner_description) <= 500);

create index logs_partner_timeline_idx
  on public.logs (user_id, log_date, activity_id, created_at, id);

create function public.partner_goal_details(
  p_owner uuid, p_date date, p_activity uuid, p_limit integer default 20, p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_target numeric;
  v_direction text;
  v_summary_value numeric;
begin
  if auth.uid() is null or p_owner is null or p_owner = auth.uid()
     or not public.partner_can_view(p_owner)
     or not exists (
       select 1 from public.profiles p
       where p.id = p_owner and p.share_activity_details
     ) then
    raise exception 'Partner activity details are unavailable' using errcode = '42501';
  end if;
  if p_date is null or p_activity is null or p_limit is null or p_limit < 1
     or p_limit > 50 or p_offset is null or p_offset < 0 or p_offset > 10000 then
    raise exception 'Invalid partner activity request' using errcode = '22023';
  end if;
  select (b.item->>'target')::numeric, b.item->>'direction', (b.item->>'value')::numeric
    into v_target, v_direction, v_summary_value
  from public.daily_summaries s,
       lateral jsonb_array_elements(s.breakdown) b(item)
  where s.user_id = p_owner and s.summary_date = p_date
    and b.item->>'activity_id' = p_activity::text
  limit 1;
  if not found then
    raise exception 'Partner goal is unavailable' using errcode = '42501';
  end if;
  with ordered as (
    select l.id, l.created_at, l.value, l.source, l.partner_description,
      sum(l.value) over (order by l.created_at, l.id) as cumulative,
      row_number() over (order by l.created_at, l.id) as position
    from public.logs l
    where l.user_id = p_owner and l.log_date = p_date and l.activity_id = p_activity
  ), page as (
    select * from ordered where position > p_offset and position <= p_offset + p_limit
  )
  select jsonb_build_object(
    'session_count', (select count(*) from ordered),
    'has_more', (select count(*) from ordered) > p_offset + p_limit,
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'logged_at', created_at, 'value', value,
        'source', source, 'description', partner_description
      ) order by created_at, id) from page
    ), '[]'::jsonb),
    'target_logged_at', (
      select min(created_at) from ordered
      where v_direction = 'at_least' and v_target > 0
        and cumulative >= v_target and v_summary_value >= v_target
    )
  ) into v_result;
  return v_result;
end $$;

revoke all on function public.partner_goal_details(uuid,date,uuid,integer,integer) from public, anon;
grant execute on function public.partner_goal_details(uuid,date,uuid,integer,integer) to authenticated;
