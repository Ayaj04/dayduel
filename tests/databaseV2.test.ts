import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const A = '00000000-0000-4000-8000-000000000011';
const B = '00000000-0000-4000-8000-000000000012';
const C = '00000000-0000-4000-8000-000000000013';
const D = '00000000-0000-4000-8000-000000000014';

test(
  'DayDuel 2 scoring, rewards, permissions and assignment lifecycle',
  { timeout: 90_000 },
  async (t) => {
    const db = new PGlite({ extensions: { pgcrypto } });
    try {
      await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key, encrypted_password text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      create publication supabase_realtime; create schema storage;
      create table storage.buckets(id text primary key, name text not null, public boolean not null default false, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text not null, name text not null);
      alter table storage.objects enable row level security; grant usage on schema storage to authenticated;
      grant select, insert, delete on storage.objects to authenticated;`);
      for (const filename of [
        '001_blueprint.sql',
        '002_integrity.sql',
        '003_api_grants.sql',
        '004_holidays_partner_space.sql',
        '005_partner_space_pin.sql',
        '006_goals_dares.sql',
        '007_profile_sharing_dares.sql',
        '008_profile_photos.sql',
        '009_dare_hard_delete.sql',
        '010_dayduel_2_core.sql',
        '015_persistent_extra_dares.sql',
        '016_unique_pending_dares.sql',
      ])
        await db.exec(
          await readFile(new URL(`../supabase/migrations/${filename}`, import.meta.url), 'utf8'),
        );
      await db.query(
        "insert into auth.users(id, encrypted_password) select id, extensions.crypt('secret', extensions.gen_salt('bf', 6)) from unnest($1::uuid[]) as id",
        [[A, B, C, D]],
      );
      const login = async (id: string) => {
        await db.exec('reset role; set role authenticated;');
        await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
      };
      const scalar = async <T>(sql: string, params: unknown[] = []) =>
        (await db.query<{ value: T }>(sql, params)).rows[0]!.value;
      for (const [id, name] of [
        [A, 'v2_a'],
        [B, 'v2_b'],
        [C, 'v2_c'],
      ] as const) {
        await login(id);
        await db.query(
          "select complete_onboarding($1,$1,'avatar','Asia/Kolkata',array[240,45,3,60]::numeric[])",
          [name],
        );
      }
      await db.exec('reset role');
      const yesterday = await scalar<string>(
        "select ((now() at time zone 'Asia/Kolkata')::date-1)::text as value",
      );
      const dayBefore = await scalar<string>('select ($1::date-1)::text as value', [yesterday]);
      await db.query('update dayduel_rules set scoring_starts_on=$1', [dayBefore]);
      const goal = (user: string, name: string) =>
        scalar<string>('select id as value from activities where user_id=$1 and name=$2', [
          user,
          name,
        ]);
      // Fixture records represent logs made on yesterday while it was still today.
      // The guard is disabled only around fixture insertion; all tested RPCs run with it enabled.
      const log = async (user: string, activity: string, amount: number, date = yesterday) => {
        await db.exec(
          'reset role; alter table public.logs disable trigger logs_today; set role authenticated;',
        );
        try {
          await db.query(
            'insert into logs(user_id,activity_id,log_date,value) values($1,$2,$3,$4)',
            [user, activity, date, amount],
          );
        } finally {
          await db.exec(
            'reset role; alter table public.logs enable trigger logs_today; set role authenticated;',
          );
        }
      };
      const score = (date = yesterday) =>
        scalar<number>('select (recompute_day($1)).base_score as value', [date]);
      await login(A);
      const study = await goal(A, 'Study'),
        exercise = await goal(A, 'Exercise'),
        food = await goal(A, 'Healthy meals'),
        gaming = await goal(A, 'Gaming');
      await t.test(
        'normalized partial scoring, caps, explicit at-most evidence and perfect day',
        async () => {
          assert.equal(await score(), 0);
          await log(A, study, 240);
          await log(A, exercise, 36);
          await log(A, food, 3);
          await log(A, gaming, 30);
          assert.equal(await score(), 82);
          await log(A, study, 600);
          await log(A, exercise, 100);
          assert.equal(await score(), 100);
          const row = await db.query<{
            progress_points: number;
            completion_points: number;
            perfect_day_bonus: number;
          }>(
            'select progress_points,completion_points,perfect_day_bonus from daily_summaries where user_id=$1 and summary_date=$2',
            [A, yesterday],
          );
          assert.equal(Number(row.rows[0]!.progress_points), 70);
          assert.equal(Number(row.rows[0]!.completion_points), 20);
          assert.equal(row.rows[0]!.perfect_day_bonus, 10);
          await db.query('select close_day($1)', [yesterday]);
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from performance_rewards where user_id=$1',
              [A],
            ),
            1,
          );
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
              [A, yesterday],
            ),
            0,
          );
        },
      );
      await t.test('claim XP once, preserving history and separate reward points', async () => {
        await db.query("select claim_performance_reward($1,'xp')", [yesterday]);
        assert.equal(
          await scalar<number>(
            'select points as value from daily_summaries where user_id=$1 and summary_date=$2',
            [A, yesterday],
          ),
          105,
        );
        assert.equal(
          await scalar<number>(
            'select reward_points as value from daily_summaries where user_id=$1 and summary_date=$2',
            [A, yesterday],
          ),
          5,
        );
        await assert.rejects(
          db.query("select claim_performance_reward($1,'token')", [yesterday]),
          /no longer claimable/,
        );
        await assert.rejects(
          db.query(
            'insert into performance_rewards(user_id,summary_date,claim_deadline) values($1,$2,now())',
            [A, yesterday],
          ),
          /permission denied/,
        );
      });
      await t.test(
        'partner sees only aggregate goal summaries, unrelated user sees none',
        async () => {
          await login(A);
          const invite = await scalar<string>('select create_invite() as value');
          await login(B);
          await db.query('select redeem_invite($1)', [invite]);
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from daily_summaries where user_id=$1 and summary_date=$2',
              [A, yesterday],
            ),
            1,
          );
          assert.equal(
            await scalar<number>('select count(*)::int as value from logs where user_id=$1', [A]),
            0,
          );
          assert.equal(
            await scalar<number>('select count(*)::int as value from activities where user_id=$1', [
              A,
            ]),
            0,
          );
          await db.exec('reset role');
          await db.query('update profiles set partner_space_enabled=false where id=$1', [B]);
          await login(B);
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from daily_summaries where user_id=$1',
              [A],
            ),
            0,
          );
          await db.exec('reset role');
          await db.query('update profiles set partner_space_enabled=true where id=$1', [B]);
          await login(C);
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from daily_summaries where user_id=$1',
              [A],
            ),
            0,
          );
        },
      );
      await t.test(
        'incomplete partner day waits for assignment; other users are denied',
        async () => {
          await db.exec('reset role');
          await db.query('update profiles set partner_space_enabled=true where id in ($1,$2)', [
            A,
            B,
          ]);
          await login(B);
          const bStudy = await goal(B, 'Study');
          await log(B, bStudy, 60);
          await db.query('select close_day($1)', [yesterday]);
          assert.equal(
            await scalar<string>(
              'select status as value from penalty_windows where user_id=$1 and source_date=$2',
              [B, yesterday],
            ),
            'awaiting_partner_assignment',
          );
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
              [B, yesterday],
            ),
            0,
          );
          await login(A);
          const card = await scalar<string>(
            "insert into penalty_cards(title,category,is_system,created_by,shared_with_partner) values('Read one poem','fun',false,$1,true) returning id as value",
            [A],
          );
          const privateCard = await scalar<string>(
            "insert into penalty_cards(title,category,is_system,created_by) values('Private stretch','fun',false,$1) returning id as value",
            [A],
          );
          await login(B);
          assert.equal(
            await scalar<number>('select count(*)::int as value from penalty_cards where id=$1', [
              card,
            ]),
            1,
          );
          assert.equal(
            await scalar<number>('select count(*)::int as value from penalty_cards where id=$1', [
              privateCard,
            ]),
            0,
          );
          assert.equal(
            (
              await db.query("update penalty_cards set title='Changed' where id=$1 returning id", [
                card,
              ])
            ).rows.length,
            0,
          );
          await login(A);
          await assert.rejects(
            db.query('select assign_partner_dare($1,$2)', [yesterday, privateCard]),
            /unavailable/,
          );
          for (const [activity, amount] of [
            [study, 240],
            [exercise, 45],
            [food, 3],
            [gaming, 30],
          ] as const)
            await log(A, activity, amount, dayBefore);
          await db.query('select close_day($1)', [dayBefore]);
          await db.query("select claim_performance_reward($1,'token')", [dayBefore]);
          const token = await scalar<string>(
            'select id as value from dare_choice_tokens where owner_id=$1 and earned_date=$2',
            [A, dayBefore],
          );
          assert.equal(
            await scalar<number>(
              'select reward_points as value from daily_summaries where user_id=$1 and summary_date=$2',
              [A, dayBefore],
            ),
            0,
          );
          await db.query(
            "select propose_personal_dare($1,$2,'Read a short poem','A gentle challenge')",
            [yesterday, token],
          );
          assert.equal(
            await scalar<string>('select status as value from dare_choice_tokens where id=$1', [
              token,
            ]),
            'reserved',
          );
          const proposal = await scalar<string>(
            'select id as value from personal_dare_proposals where recipient_id=$1 and source_date=$2',
            [B, yesterday],
          );
          await login(B);
          await db.query('select respond_personal_dare($1,false)', [proposal]);
          await login(A);
          assert.equal(
            await scalar<string>('select status as value from dare_choice_tokens where id=$1', [
              token,
            ]),
            'available',
          );
          await login(C);
          await assert.rejects(
            db.query('select assign_partner_dare($1,$2)', [yesterday, card]),
            /No active partner/,
          );
          await login(A);
          await db.query('select assign_partner_dare($1,$2)', [yesterday, card]);
          assert.equal(
            await scalar<string>(
              'select assignment_source as value from user_penalties where user_id=$1 and source_date=$2',
              [B, yesterday],
            ),
            'partner_pool_selection',
          );
          await assert.rejects(
            db.query('select assign_partner_dare($1,$2)', [yesterday, card]),
            /window has closed/,
          );
          await db.exec('reset role');
          await db.query(
            "update penalty_windows set assignment_deadline=now()-interval '1 minute' where user_id=$1 and source_date=$2",
            [B, yesterday],
          );
          await db.query('select private.process_expired_dayduel2()');
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
              [B, yesterday],
            ),
            1,
          );
        },
      );
      await t.test('explicit zero confirmation and personal fallback', async () => {
        await login(C);
        const cGaming = await goal(C, 'Gaming');
        assert.equal(await score(), 0);
        const result = await db.query<{ base_score: number }>(
          'select (confirm_zero_activity($1)).base_score as base_score',
          [cGaming],
        );
        assert.equal(result.rows[0]!.base_score, 11);
        await db.query('select close_day($1)', [yesterday]);
        assert.equal(
          await scalar<string>(
            'select status as value from penalty_windows where user_id=$1 and source_date=$2',
            [C, yesterday],
          ),
          'auto_assigned',
        );
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
            [C, yesterday],
          ),
          1,
        );
      });
      await t.test(
        'expired partner window and closed-app day are processed by server tick',
        async () => {
          await login(B);
          await db.query('select close_day($1)', [dayBefore]);
          assert.equal(
            await scalar<string>(
              'select status as value from penalty_windows where user_id=$1 and source_date=$2',
              [B, dayBefore],
            ),
            'awaiting_partner_assignment',
          );
          await db.exec('reset role');
          await db.query(
            "update penalty_windows set assignment_deadline=now()-interval '1 minute' where user_id=$1 and source_date=$2",
            [B, dayBefore],
          );
          await login(D);
          await db.query(
            "select complete_onboarding('v2_d','v2_d','avatar','Asia/Kolkata',array[240,45,3,60]::numeric[])",
          );
          await db.exec('reset role');
          await db.query('update profiles set last_closed_date=$1 where id=$2', [dayBefore, D]);
          await db.query('select private.process_dayduel2_tick()');
          assert.equal(
            await scalar<string>(
              'select status as value from penalty_windows where user_id=$1 and source_date=$2',
              [B, dayBefore],
            ),
            'auto_assigned',
          );
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
              [B, dayBefore],
            ),
            1,
          );
          assert.equal(
            await scalar<string>(
              'select day_status as value from daily_summaries where user_id=$1 and summary_date=$2',
              [D, yesterday],
            ),
            'missed',
          );
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
              [D, yesterday],
            ),
            1,
          );
          await db.query('select private.process_dayduel2_tick()');
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2',
              [D, yesterday],
            ),
            1,
          );
        },
      );
      await t.test(
        'partner dare snapshots are read-only and obey live sharing and hard deletion',
        async () => {
          await login(A);
          const assigned = await db.query<{ id: string; title: string; assignment_source: string }>(
            'select id,title,assignment_source from user_penalties where user_id=$1 order by source_date',
            [B],
          );
          assert.equal(assigned.rows.length, 2);
          assert.deepEqual(
            new Set(assigned.rows.map((row) => row.assignment_source)),
            new Set(['automatic', 'partner_pool_selection']),
          );
          const chosen = assigned.rows.find(
            (row) => row.assignment_source === 'partner_pool_selection',
          )!;
          assert.equal(chosen.title, 'Read one poem');
          assert.equal(
            (
              await db.query('update user_penalties set status=$1 where id=$2 returning id', [
                'done',
                chosen.id,
              ])
            ).rows.length,
            0,
          );
          assert.equal(
            (await db.query('delete from user_penalties where id=$1 returning id', [chosen.id]))
              .rows.length,
            0,
          );
          await login(C);
          assert.equal(
            (await db.query('select id from user_penalties where user_id=$1', [B])).rows.length,
            0,
          );
          await db.exec('reset role');
          await db.query('update profiles set partner_space_enabled=false where id=$1', [B]);
          await login(A);
          assert.equal(
            (await db.query('select id from user_penalties where user_id=$1', [B])).rows.length,
            0,
          );
          await db.exec('reset role');
          await db.query('update profiles set partner_space_enabled=true where id=$1', [B]);
          await login(A);
          assert.equal(
            (await db.query('select id from user_penalties where user_id=$1', [B])).rows.length,
            2,
          );
          await login(B);
          await db.query('update user_penalties set status=$1,completed_at=now() where id=$2', [
            'done',
            chosen.id,
          ]);
          await login(A);
          assert.equal(
            await scalar<string>('select status as value from user_penalties where id=$1', [
              chosen.id,
            ]),
            'done',
          );
          await login(B);
          await db.query('delete from user_penalties where id=$1', [chosen.id]);
          await login(A);
          assert.equal(
            (await db.query('select id from user_penalties where id=$1', [chosen.id])).rows.length,
            0,
          );
        },
      );
      await t.test('unclaimed excellent reward falls back to five XP exactly once', async () => {
        await login(C);
        for (const [name, amount] of [
          ['Study', 240],
          ['Exercise', 45],
          ['Healthy meals', 3],
          ['Gaming', 20],
        ] as const)
          await log(C, await goal(C, name), amount, dayBefore);
        await db.query('select close_day($1)', [dayBefore]);
        await db.exec('reset role');
        await db.query(
          "update performance_rewards set claim_deadline=now()-interval '1 minute' where user_id=$1 and summary_date=$2",
          [C, dayBefore],
        );
        await db.query('select private.process_dayduel2_tick()');
        await db.query('select private.process_dayduel2_tick()');
        assert.equal(
          await scalar<number>(
            'select points as value from daily_summaries where user_id=$1 and summary_date=$2',
            [C, dayBefore],
          ),
          105,
        );
        assert.equal(
          await scalar<string>(
            'select status as value from performance_rewards where user_id=$1 and summary_date=$2',
            [C, dayBefore],
          ),
          'auto_claimed',
        );
      });
      await t.test(
        'extra partner dares stack and remain completable after the target date',
        async () => {
          await db.exec('reset role');
          const sharedCard = await scalar<string>(
            'select id as value from penalty_cards where created_by=$1 and shared_with_partner limit 1',
            [A],
          );
          await login(C);
          await assert.rejects(
            db.query('select give_extra_partner_dare($1)', [sharedCard]),
            /No active partner/,
          );
          await login(A);
          await db.query('select give_extra_partner_dare($1)', [sharedCard]);
          await assert.rejects(
            db.query('select give_extra_partner_dare($1)', [sharedCard]),
            /already pending/,
          );
          const secondCard = await scalar<string>(
            "insert into penalty_cards(title,category,is_system,created_by,shared_with_partner) values('Try a new recipe','fun',false,$1,true) returning id as value",
            [A],
          );
          await db.query('select give_extra_partner_dare($1)', [secondCard]);
          await db.exec('reset role');
          await db.query(
            "update user_penalties set source_date=$1 where id=(select id from user_penalties where user_id=$2 and assignment_source='partner_extra' limit 1)",
            [yesterday, B],
          );
          await login(A);
          assert.equal(
            await scalar<number>(
              "select count(*)::int as value from user_penalties where user_id=$1 and assignment_source='partner_extra'",
              [B],
            ),
            2,
          );
          await db.exec('reset role');
          await db.query(
            "delete from user_penalties where user_id=$1 and source_date=$2 and assignment_source<>'partner_extra'",
            [B, yesterday],
          );
          await db.query(
            "update penalty_windows set status='awaiting_partner_assignment',assignment_deadline=now()-interval '1 minute' where user_id=$1 and source_date=$2",
            [B, yesterday],
          );
          await db.query('select private.process_penalty_window($1,$2)', [B, yesterday]);
          assert.equal(
            await scalar<number>(
              "select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2 and assignment_source<>'partner_extra'",
              [B, yesterday],
            ),
            1,
          );
          assert.equal(
            await scalar<number>(
              "select count(*)::int as value from user_penalties ordinary where ordinary.user_id=$1 and ordinary.source_date=$2 and ordinary.assignment_source='automatic' and exists (select 1 from user_penalties pending where pending.user_id=$1 and pending.status='pending' and pending.assignment_source='partner_extra' and pending.card_id=ordinary.card_id)",
              [B, yesterday],
            ),
            0,
          );
          await login(B);
          const extra = await scalar<string>(
            "select id as value from user_penalties where user_id=$1 and assignment_source='partner_extra' limit 1",
            [B],
          );
          await db.exec('reset role');
          await db.query('update user_penalties set due_date=current_date-5 where id=$1', [extra]);
          await login(B);
          await db.query("update user_penalties set status='done',completed_at=now() where id=$1", [
            extra,
          ]);
          assert.equal(
            await scalar<string>('select status as value from user_penalties where id=$1', [extra]),
            'done',
          );
        },
      );
      await t.test(
        'automatic choice rotates to the least recently assigned completed dare',
        async () => {
          await db.exec('reset role');
          const older = await scalar<string>(
            "insert into penalty_cards(title,category,is_system,created_by) values('Old rotation card','fun',false,$1) returning id as value",
            [B],
          );
          const newer = await scalar<string>(
            "insert into penalty_cards(title,category,is_system,created_by) values('Recent rotation card','fun',false,$1) returning id as value",
            [B],
          );
          await db.query(
            'insert into hidden_penalty_cards(user_id,card_id) select $1,id from penalty_cards where id not in ($2,$3) on conflict do nothing',
            [B, older, newer],
          );
          await db.query(
            "insert into user_penalties(user_id,source_date,card_id,title,due_date,status,created_at,assignment_source) values($1,$2::date-10,$3,'Old rotation card',$2::date-8,'done',now()-interval '10 days','partner_extra'),($1,$2::date-9,$4,'Recent rotation card',$2::date-7,'done',now()-interval '1 day','partner_extra')",
            [B, yesterday, older, newer],
          );
          await db.query(
            "delete from user_penalties where user_id=$1 and source_date=$2 and assignment_source<>'partner_extra'",
            [B, yesterday],
          );
          await db.query(
            "update penalty_windows set status='awaiting_partner_assignment',assignment_deadline=now()-interval '1 minute' where user_id=$1 and source_date=$2",
            [B, yesterday],
          );
          await db.query('select private.process_penalty_window($1,$2)', [B, yesterday]);
          assert.equal(
            await scalar<string>(
              "select card_id as value from user_penalties where user_id=$1 and source_date=$2 and assignment_source='automatic'",
              [B, yesterday],
            ),
            older,
          );
        },
      );
    } finally {
      await db.close();
    }
  },
);
