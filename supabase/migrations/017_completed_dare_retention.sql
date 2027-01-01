-- Completed assigned dares are hard-deleted ten days after completion.
-- Pending dares, cards, summaries, rewards and assignment windows are untouched.
-- The existing daily DayDuel retention job invokes this bounded cleanup.
create index if not exists user_penalties_completed_retention_idx
  on public.user_penalties(completed_at, id)
  where status = 'done' and completed_at is not null;

-- Use database time for new completions, including updates from older APKs.
-- Existing completed rows retain their recorded completion timestamps.
create function private.stamp_dare_completed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.completed_at := case when new.status = 'done' then now() else null end;
  elsif new.status <> 'done' then
    new.completed_at := null;
  elsif old.status <> 'done' then
    new.completed_at := now();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end $$;
revoke all on function private.stamp_dare_completed_at() from public, anon, authenticated;
create trigger stamp_dare_completed_at
  before insert or update of status, completed_at on public.user_penalties
  for each row execute function private.stamp_dare_completed_at();

create function private.cleanup_completed_dares() returns integer
language plpgsql security definer set search_path = '' as $$
declare removed_count integer;
begin
  with expired as (
    select id from public.user_penalties
    where status = 'done' and completed_at < now() - interval '10 days'
    order by completed_at, id
    limit 100
    for update skip locked
  )
  delete from public.user_penalties p using expired e
  where p.id = e.id and p.status = 'done'
    and p.completed_at < now() - interval '10 days';
  get diagnostics removed_count = row_count;
  return removed_count;
end $$;
revoke all on function private.cleanup_completed_dares() from public, anon, authenticated;

-- Keep the existing schedule and its operational cleanup intact.
create or replace function private.cleanup_dayduel_operational() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.cleanup_completed_dares();
  delete from public.diagnostic_events
  where id in (
    select id from public.diagnostic_events
    where last_seen_at < now() - interval '30 days'
    order by last_seen_at limit 500
  );
  delete from cron.job_run_details
  where runid in (
    select runid from cron.job_run_details
    where jobid in (
      select jobid from cron.job
      where jobname in ('dayduel-2-expired-windows-and-rewards',
                        'dayduel-free-plan-retention')
    ) and start_time < now() - interval '7 days'
    order by start_time limit 2000
  );
end $$;
revoke all on function private.cleanup_dayduel_operational() from public, anon, authenticated;
