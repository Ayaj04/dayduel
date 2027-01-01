-- Dares remain pending after their target date. Permit separate partner extras
-- without changing the one ordinary assignment per incomplete day invariant.
alter table public.user_penalties
  drop constraint user_penalties_user_id_source_date_key;
create unique index user_penalties_one_regular_dare_per_day
  on public.user_penalties(user_id, source_date)
  where assignment_source <> 'partner_extra';

alter table public.user_penalties
  drop constraint user_penalties_assignment_source_check;
alter table public.user_penalties
  add constraint user_penalties_assignment_source_check
  check (assignment_source in
    ('automatic','partner_pool_selection','partner_choice_token','partner_extra'));

-- The ordinary assignment job must ignore extra dares for the same date.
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
  select id into v_id from public.user_penalties
    where user_id=p_user and source_date=p_date and assignment_source<>'partner_extra';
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
    on conflict(user_id,source_date) where assignment_source<>'partner_extra' do nothing;
  update public.penalty_windows set status='auto_assigned',assignment_source='automatic',assigned_at=now()
    where user_id=p_user and source_date=p_date;
end $$;

create function public.give_extra_partner_dare(p_card_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_partner uuid; v_card public.penalty_cards%rowtype;
  v_date date; v_id uuid;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if not exists(select 1 from public.profiles where id=uid and partner_space_enabled) then
    raise exception 'Turn on Partner Space first'; end if;
  select case when requester_id=uid then partner_id else requester_id end into v_partner
    from public.partnerships where status='active' and (requester_id=uid or partner_id=uid) limit 1;
  if v_partner is null then raise exception 'No active partner'; end if;
  if not exists(select 1 from public.profiles where id=v_partner and share_with_partner
    and partner_space_enabled and penalty_enabled) then raise exception 'Partner assignment is unavailable'; end if;
  select * into v_card from public.penalty_cards where id=p_card_id and
    (is_system or (shared_with_partner and created_by in (uid,v_partner))) and
    not exists(select 1 from public.hidden_penalty_cards where user_id=v_partner and card_id=p_card_id);
  if not found then raise exception 'Dare card is unavailable'; end if;
  v_date:=public.user_today(v_partner);
  insert into public.user_penalties(user_id,source_date,card_id,title,description,due_date,assigned_by,assignment_source)
    values(v_partner,v_date,v_card.id,v_card.title,v_card.description,v_date+2,uid,'partner_extra')
    returning id into v_id;
  return v_id;
end $$;
revoke all on function public.give_extra_partner_dare(uuid) from public,anon;
grant execute on function public.give_extra_partner_dare(uuid) to authenticated;
