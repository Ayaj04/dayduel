-- Apply after 013. Existing one-minute scoring job remains unchanged.
-- A daily bounded cleanup removes only temporary diagnostics and this app's
-- old Cron execution records. It never deletes user goals, scores, or dares.
-- The existing one-minute reward expiry query filters these exact rows.
create index if not exists performance_rewards_due_idx
  on public.performance_rewards(claim_deadline) where status='eligible';
create or replace function private.cleanup_dayduel_operational() returns void
language plpgsql security definer set search_path='' as $$
begin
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
revoke all on function private.cleanup_dayduel_operational() from public,anon,authenticated;
select cron.schedule('dayduel-free-plan-retention','17 3 * * *',
  'select private.cleanup_dayduel_operational()');
