-- Prevent another assignment of an unfinished dare, including when a partner
-- manually selects an extra. Existing assigned snapshots are untouched.
create function private.guard_duplicate_pending_dare() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status <> 'pending' then return new; end if;
  -- Serialize inserts for this recipient so concurrent assignment paths agree.
  perform 1 from public.profiles where id=new.user_id for update;
  if exists (
    select 1 from public.user_penalties p
    where p.user_id=new.user_id and p.status='pending' and p.id<>new.id
      and (p.card_id=new.card_id or lower(btrim(p.title))=lower(btrim(new.title)))
  ) then
    raise exception 'This dare is already pending for your partner';
  end if;
  return new;
end $$;
revoke all on function private.guard_duplicate_pending_dare() from public,anon,authenticated;
create trigger guard_duplicate_pending_dare
  before insert or update of user_id,card_id,title,status on public.user_penalties
  for each row execute function private.guard_duplicate_pending_dare();

-- Prefer unused cards, then completed cards least recently assigned. Pending
-- cards are excluded. Random ordering breaks ties between equally old cards.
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
    and not exists(select 1 from public.user_penalties pending
      where pending.user_id=p_user and pending.status='pending'
        and (pending.card_id=c.id or lower(btrim(pending.title))=lower(btrim(c.title))))
    order by
      (select max(history.created_at) from public.user_penalties history
        where history.user_id=p_user
          and (history.card_id=c.id or lower(btrim(history.title))=lower(btrim(c.title)))) asc nulls first,
      random() limit 1;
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
