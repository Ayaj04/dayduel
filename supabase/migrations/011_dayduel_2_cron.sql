-- Apply only after 010 and after confirming Supabase Cron is available.
-- The database-owned job runs without a device or remote push service.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule('dayduel-2-expired-windows-and-rewards', '* * * * *',
  'select private.process_dayduel2_tick()');
