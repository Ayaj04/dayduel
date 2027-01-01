import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const A = '00000000-0000-4000-8000-000000000041';
const B = '00000000-0000-4000-8000-000000000042';

test('history overview and diagnostics preserve privacy and aggregate repeat errors', { timeout: 60_000 }, async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
      create table public.daily_summaries (
        user_id uuid not null, summary_date date not null, day_status text not null,
        goals_total integer not null, goals_met integer not null, is_closed boolean not null,
        scoring_version integer not null, base_score integer not null,
        reward_points integer not null, primary key(user_id,summary_date)
      );
      alter table public.daily_summaries enable row level security;
      create policy own_summary on public.daily_summaries for select to authenticated
        using (user_id=auth.uid());
      grant select on public.daily_summaries to authenticated;
      create schema private; create schema cron;
      create table cron.job(jobid bigint primary key, jobname text not null);
      create table cron.job_run_details(runid bigint primary key, jobid bigint, start_time timestamptz);
      create table public.performance_rewards(claim_deadline timestamptz, status text);
      create table public.user_penalties(
        id uuid primary key default gen_random_uuid(),
        status text not null,
        completed_at timestamptz
      );
      create function cron.schedule(text,text,text) returns integer language sql as $$ select 1 $$;`);
    await db.exec(await readFile(
      new URL('../supabase/migrations/013_free_plan_history_diagnostics.sql', import.meta.url),
      'utf8',
    ));
    await db.query('insert into auth.users(id) values ($1),($2)', [A, B]);
    await db.query(`insert into public.daily_summaries values
      ($1,'2026-12-12','won',2,2,true,2,100,5),
      ($1,'2026-12-13','holiday',0,0,true,2,0,0),
      ($1,'2026-12-14','won',2,2,true,2,80,0),
      ($1,'2026-12-15','missed',2,0,true,2,0,0),
      ($1,'2026-12-16','won',2,2,true,2,100,5),
      ($1,'2026-12-17','won',2,2,true,2,70,0),
      ($1,'2026-12-18','open',2,2,false,2,100,0),
      ($2,'2026-12-17','won',1,1,true,2,100,5)`, [A, B]);
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [A]);
    const stats = await db.query<{ value: {
      current_streak: number; best_streak: number; excellent_days: number; bonus_xp: number;
    } }>("select public.history_overview('2026-12-18') as value");
    assert.deepEqual(stats.rows[0]?.value, {
      current_streak: 3, best_streak: 3, excellent_days: 2, bonus_xp: 10,
    });
    await db.query("select public.report_diagnostic('action','save_goal','PGRST500','error','2.2.0')");
    await db.exec("reset role; update public.diagnostic_events set last_seen_at=now()-interval '16 minutes'; set role authenticated");
    await db.query("select public.report_diagnostic('action','save_goal','PGRST500','error','2.2.0')");
    await assert.rejects(db.query('select * from public.diagnostic_events'), /permission denied/);
    await assert.rejects(
      db.query("select public.report_diagnostic('action','save_goal','private note','error','2.2.0')"),
      /invalid diagnostic fields/,
    );
    await db.exec('reset role');
    const events = await db.query<{ occurrence_count: number; user_id: string }>(
      'select occurrence_count,user_id from public.diagnostic_events',
    );
    assert.equal(events.rows.length, 1);
    assert.equal(events.rows[0]?.occurrence_count, 2);
    assert.equal(events.rows[0]?.user_id, A);
    await db.exec('set role anon');
    await assert.rejects(
      db.query("select public.history_overview('2026-12-18')"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select public.report_diagnostic('action','save_goal','PGRST500','error','2.2.0')"),
      /permission denied/,
    );
    await db.exec('reset role');
    await db.exec(await readFile(
      new URL('../supabase/migrations/014_free_plan_cleanup.sql', import.meta.url),
      'utf8',
    ));
    await db.exec(`insert into cron.job values (1,'dayduel-2-expired-windows-and-rewards'),(2,'unrelated'),(3,'dayduel-free-plan-retention');
      insert into cron.job_run_details values
        (1,1,now()-interval '8 days'),(2,1,now()),(3,2,now()-interval '8 days'),
        (4,3,now()-interval '8 days');
      update public.diagnostic_events set last_seen_at=now()-interval '31 days';
      select private.cleanup_dayduel_operational();`);
    const remaining = await db.query<{ runid: number }>('select runid from cron.job_run_details order by runid');
    assert.deepEqual(remaining.rows.map((row) => Number(row.runid)), [2, 3]);
    const count = await db.query<{ count: number }>('select count(*)::integer as count from public.diagnostic_events');
    assert.equal(count.rows[0]?.count, 0);

    await db.exec(`insert into public.user_penalties(status,completed_at)
      select 'done', now()-interval '11 days' from generate_series(1,101);
      insert into public.user_penalties(status,completed_at) values
        ('done',now()-interval '9 days'),
        ('done',null),
        ('pending',now()-interval '20 days');`);
    await db.exec(await readFile(
      new URL('../supabase/migrations/017_completed_dare_retention.sql', import.meta.url),
      'utf8',
    ));
    await db.exec('select private.cleanup_dayduel_operational()');
    const oldCompleted = async () => (await db.query<{ count: number }>(
      "select count(*)::integer as count from public.user_penalties where status='done' and completed_at<now()-interval '10 days'",
    )).rows[0]!.count;
    assert.equal(await oldCompleted(), 1, 'one bounded batch removes at most 100 dares');
    await db.exec('select private.cleanup_dayduel_operational()');
    assert.equal(await oldCompleted(), 0);
    const protectedRows = await db.query<{ status: string; completed_at: string | null }>(
      "select status,completed_at from public.user_penalties order by status,completed_at nulls last",
    );
    assert.equal(protectedRows.rows.length, 3, 'recent, pending and undated completed dares remain');
    assert.deepEqual(protectedRows.rows.map((row) => row.status), ['done','done','pending']);
    const pendingId = (await db.query<{ id: string }>(
      "select id from public.user_penalties where status='pending'",
    )).rows[0]!.id;
    const beforeCompletion = Date.now();
    const stamped = (await db.query<{ completed_at: string }>(
      "update public.user_penalties set status='done',completed_at=now()-interval '40 days' where id=$1 returning completed_at",
      [pendingId],
    )).rows[0]!.completed_at;
    assert.ok(new Date(stamped).getTime() >= beforeCompletion - 1000, 'server time wins over device time');
    const unchanged = (await db.query<{ completed_at: string }>(
      "update public.user_penalties set completed_at=now()-interval '40 days' where id=$1 returning completed_at",
      [pendingId],
    )).rows[0]!.completed_at;
    assert.equal(
      new Date(unchanged).getTime(),
      new Date(stamped).getTime(),
      'completion time cannot be rewritten later',
    );
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select private.cleanup_completed_dares()'), /permission denied/);
    await db.exec('reset role');
  } finally {
    await db.close();
  }
});
