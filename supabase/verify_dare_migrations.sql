-- Read-only verification for migrations 015 and 016.
-- Run before and after applying the migrations. Record the three row counts.
select
  (select count(*) from public.user_penalties) as assigned_dares,
  (select count(*) from public.daily_summaries) as daily_summaries,
  (select count(*) from public.performance_rewards) as performance_rewards,
  to_regclass('public.user_penalties_one_regular_dare_per_day') is not null
    as migration_015_unique_index,
  to_regprocedure('public.give_extra_partner_dare(uuid)') is not null
    as migration_015_extra_dare_rpc,
  exists (
    select 1 from pg_catalog.pg_trigger
    where tgname = 'guard_duplicate_pending_dare' and not tgisinternal
      and tgrelid = 'public.user_penalties'::regclass
  ) as migration_016_duplicate_guard;
