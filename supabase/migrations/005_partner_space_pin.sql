-- The Partner Space PIN is separate from the device-local Partner View PIN.
-- Its hash stays in a non-exposed schema so profile updates cannot reveal it.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.partner_space_pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  recovery_question text not null,
  answer_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  answer_failed_attempts integer not null default 0,
  answer_locked_until timestamptz
);
alter table private.partner_space_pins enable row level security;
revoke all on private.partner_space_pins from public, anon, authenticated;

create or replace function public.partner_space_pin_question() returns text
language sql stable security definer set search_path = '' as $$
  select recovery_question from private.partner_space_pins where user_id = (select auth.uid())
$$;

create or replace function public.setup_partner_space_pin(
  p_account_password text, p_pin text, p_question text, p_answer text
) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_password_hash text;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_pin !~ '^[0-9]{6}$' then raise exception 'Use exactly 6 digits for the Partner Space PIN'; end if;
  if p_question not in (
    'What was the name of your first school?',
    'What is the name of your childhood best friend?',
    'What was the name of your first pet?'
  ) then raise exception 'Choose a listed recovery question'; end if;
  if length(btrim(coalesce(p_answer, ''))) < 3 then raise exception 'Use an answer of at least 3 characters'; end if;
  if exists(select 1 from private.partner_space_pins where user_id = uid) then
    raise exception 'Partner Space PIN is already set';
  end if;
  select encrypted_password into v_password_hash from auth.users where id = uid;
  if v_password_hash is null or p_account_password is null
    or extensions.crypt(p_account_password, v_password_hash) <> v_password_hash then
    raise exception 'Account password is incorrect';
  end if;
  insert into private.partner_space_pins(user_id, pin_hash, recovery_question, answer_hash)
    values (uid, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), p_question,
      extensions.crypt(lower(btrim(p_answer)), extensions.gen_salt('bf', 10)));
end $$;

create or replace function public.change_partner_space_pin(p_answer text, p_new_pin text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); v_pin private.partner_space_pins%rowtype; v_count integer;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_new_pin !~ '^[0-9]{6}$' then raise exception 'Use exactly 6 digits for the Partner Space PIN'; end if;
  select * into v_pin from private.partner_space_pins where user_id = uid for update;
  if not found then raise exception 'Set a Partner Space PIN first'; end if;
  if v_pin.answer_locked_until > now() then
    raise exception 'Too many wrong answers. Try again in 30 seconds';
  end if;
  if p_answer is null or
    extensions.crypt(lower(btrim(p_answer)), v_pin.answer_hash) <> v_pin.answer_hash then
    v_count := case when v_pin.answer_locked_until is not null then 1 else v_pin.answer_failed_attempts + 1 end;
    update private.partner_space_pins set answer_failed_attempts = case when v_count >= 5 then 0 else v_count end,
      answer_locked_until = case when v_count >= 5 then now() + interval '30 seconds' else null end
      where user_id = uid;
    return false;
  end if;
  update private.partner_space_pins set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf', 10)),
    failed_attempts = 0, locked_until = null, answer_failed_attempts = 0, answer_locked_until = null
    where user_id = uid;
  return true;
end $$;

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
    update public.profiles set partner_space_enabled = false, share_with_partner = false where id = uid;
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

-- Direct profile updates cannot bypass the PIN. The RPC above runs as the
-- database owner, while API writes run as the authenticated role.
create or replace function public.guard_partner_space_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.partner_space_enabled and not old.partner_space_enabled and current_user = 'authenticated' then
    raise exception 'Use the Partner Space PIN to turn it on';
  end if;
  if not new.partner_space_enabled then
    if old.partner_space_enabled and current_user = 'authenticated' then
      raise exception 'Use the Partner Space setting to turn it off';
    end if;
    new.share_with_partner := false;
  end if;
  return new;
end $$;
create trigger profiles_partner_space_guard before update on public.profiles
for each row execute function public.guard_partner_space_update();

update public.profiles set share_with_partner = false where partner_space_enabled = false;

revoke all on function public.partner_space_pin_question(),
  public.setup_partner_space_pin(text,text,text,text),
  public.change_partner_space_pin(text,text),
  public.set_partner_space_enabled(boolean,text) from public, anon;
grant execute on function public.partner_space_pin_question(),
  public.setup_partner_space_pin(text,text,text,text),
  public.change_partner_space_pin(text,text),
  public.set_partner_space_enabled(boolean,text) to authenticated;
