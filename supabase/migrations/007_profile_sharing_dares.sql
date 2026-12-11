-- Editable profile details, automatic partner sharing and per-user system dare removal.
alter table public.profiles add column bio text not null default '';
alter table public.profiles add column photo_path text;
alter table public.profiles add constraint profiles_bio_length check (char_length(bio) <= 200);
alter table public.profiles add constraint profiles_photo_path_owner check (
  photo_path is null or photo_path like id::text || '/%.jpg' or photo_path like id::text || '/%.png'
);

-- Replace the old guard before updating rows; it forced sharing off when Partner Space was off.
create or replace function public.guard_partner_space_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.partner_space_enabled and not old.partner_space_enabled and current_user = 'authenticated' then
    raise exception 'Use the Partner Space PIN to turn it on';
  end if;
  if not new.partner_space_enabled and old.partner_space_enabled and current_user = 'authenticated' then
    raise exception 'Use the Partner Space setting to turn it off';
  end if;
  new.share_with_partner := true;
  return new;
end $$;

alter table public.profiles alter column share_with_partner set default true;
update public.profiles set share_with_partner = true where not share_with_partner;
alter table public.profiles add constraint profiles_share_mandatory check (share_with_partner);

-- Partner Space controls which UI is shown. Sharing is part of an active pairing.
create or replace function public.set_partner_space_enabled(p_enabled boolean, p_pin text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_pin private.partner_space_pins%rowtype; v_count integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_enabled is null then raise exception 'Choose a Partner Space setting'; end if;
  if not p_enabled then
    if not exists(select 1 from private.partner_space_pins where user_id = uid) then
      raise exception 'Set a Partner Space PIN before turning it off';
    end if;
    update public.profiles set partner_space_enabled = false where id = uid;
    return true;
  end if;
  select * into v_pin from private.partner_space_pins where user_id = uid for update;
  if not found then raise exception 'Set a Partner Space PIN first'; end if;
  if v_pin.locked_until > now() then
    raise exception 'Too many wrong PINs. Try again in 30 seconds';
  end if;
  if p_pin is null or extensions.crypt(p_pin, v_pin.pin_hash) <> v_pin.pin_hash then
    v_count := case when v_pin.locked_until is not null then 1 else v_pin.failed_attempts + 1 end;
    update private.partner_space_pins set failed_attempts = case when v_count >= 5 then 0 else v_count end,
      locked_until = case when v_count >= 5 then now() + interval '30 seconds' else null end
      where user_id = uid;
    return false;
  end if;
  update private.partner_space_pins set failed_attempts = 0, locked_until = null where user_id = uid;
  update public.profiles set partner_space_enabled = true where id = uid;
  return true;
end $$;

create table public.hidden_penalty_cards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.penalty_cards(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, card_id)
);
alter table public.hidden_penalty_cards enable row level security;
create policy hidden_cards_own on public.hidden_penalty_cards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.hidden_penalty_cards from anon, authenticated;
grant select, insert, delete on public.hidden_penalty_cards to authenticated;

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
      where (c.is_system or c.created_by = uid or public.is_active_partner(c.created_by))
        and not exists(select 1 from public.hidden_penalty_cards h where h.user_id = uid and h.card_id = c.id)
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
  if not exists(select 1 from public.profiles where id = v_partner and penalty_enabled) then
    raise exception 'Your partner has dares turned off';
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
    and (is_system or created_by = uid or created_by = v_partner)
    and not exists(select 1 from public.hidden_penalty_cards h where h.user_id = v_partner and h.card_id = p_card_id);
  if not found then raise exception 'Dare card is unavailable'; end if;
  update public.user_penalties set card_id = v_card.id, title = v_card.title,
    description = v_card.description, assigned_by = uid where id = v_penalty.id;
end $$;
