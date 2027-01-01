import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
const A = '00000000-0000-4000-8000-000000000001',
  B = '00000000-0000-4000-8000-000000000002',
  C = '00000000-0000-4000-8000-000000000003';

test(
  'database migrations, scoring, privacy and partnership integration',
  { timeout: 60000 },
  async (t) => {
    const db = new PGlite({ extensions: { pgcrypto } });
    try {
      await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key, encrypted_password text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      create publication supabase_realtime;
      create schema storage;
      create table storage.buckets(id text primary key, name text not null, public boolean not null default false,
        file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text not null, name text not null);
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select, insert, delete on storage.objects to authenticated;`);
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/001_blueprint.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/002_integrity.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/003_api_grants.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/004_holidays_partner_space.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/005_partner_space_pin.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/006_goals_dares.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/007_profile_sharing_dares.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/008_profile_photos.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/009_dare_hard_delete.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.exec(
        await readFile(
          new URL('../supabase/migrations/010_dayduel_2_core.sql', import.meta.url),
          'utf8',
        ),
      );
      await db.query(
        "insert into auth.users(id, encrypted_password) select id, extensions.crypt('account-secret', extensions.gen_salt('bf', 6)) from unnest($1::uuid[]) as id",
        [[A, B, C]],
      );
      const login = async (id: string) => {
        await db.exec('reset role; set role authenticated;');
        await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
      };
      const scalar = async <T>(sql: string, params: unknown[] = []) =>
        (await db.query<{ value: T }>(sql, params)).rows[0]!.value;
      for (const [id, username] of [
        [A, 'player_a'],
        [B, 'player_b'],
        [C, 'player_c'],
      ] as const) {
        await login(id);
        await db.query(
          "select complete_onboarding($1,$2,'🔥','Asia/Kolkata',array[240,45,3,60]::numeric[])",
          [username, username],
        );
      }
      await login(A);
      const today = await scalar<string>('select user_today($1)::text as value', [A]);
      const getGoal = async (name: string) =>
        scalar<string>('select id as value from activities where user_id=$1 and name=$2', [
          A,
          name,
        ]);
      const study = await getGoal('Study'),
        exercise = await getGoal('Exercise'),
        food = await getGoal('Healthy meals'),
        gaming = await getGoal('Gaming');
      const add = async (goal: string, amount: number) =>
        db.query('insert into logs(user_id,activity_id,log_date,value) values($1,$2,$3,$4)', [
          A,
          goal,
          today,
          amount,
        ]);
      const points = () => scalar<number>('select (recompute_day($1)).points as value', [today]);
      await t.test(
        'API grants allow app reads but deny anonymous and destructive access',
        async () => {
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from penalty_cards where is_system',
            ),
            14,
          );
          assert.equal(
            await scalar<boolean>(
              "select has_table_privilege('authenticated', 'public.activities', 'TRUNCATE') as value",
            ),
            false,
          );
          assert.equal(
            await scalar<boolean>(
              "select has_table_privilege('authenticated', 'public.daily_summaries', 'UPDATE') as value",
            ),
            false,
          );
          await db.exec('reset role; set role anon;');
          await assert.rejects(db.query('select * from profiles'), /permission denied/);
          await assert.rejects(db.query('select create_invite()'), /permission denied/);
          await login(A);
        },
      );
      await t.test(
        'atomic onboarding creates four goals totaling 80 and starts closure at yesterday',
        async () => {
          assert.equal(
            await scalar<number>('select sum(points_weight)::int as value from activities'),
            80,
          );
          assert.equal(await scalar<number>('select count(*)::int as value from activities'), 4);
          assert.equal(
            await scalar<boolean>(
              'select last_closed_date = user_today(id)-1 as value from profiles where id=$1',
              [A],
            ),
            true,
          );
        },
      );
      await t.test('SQL scoring matches 0 → 18 → 100 → 70', async () => {
        assert.equal(await points(), 0);
        await add(study, 60);
        assert.equal(await points(), 18);
        await add(study, 180);
        await add(exercise, 45);
        await add(food, 3);
        assert.equal(await points(), 100);
        await add(gaming, 61);
        assert.equal(await points(), 70);
      });
      await t.test(
        'goal budgets, today-only logs, and archive-only deletion are enforced',
        async () => {
          await assert.rejects(
            db.query('update activities set points_weight=31 where id=$1', [study]),
            /at most 80/,
          );
          await assert.rejects(
            db.query(
              'insert into logs(user_id,activity_id,log_date,value) values($1,$2,$3::date-1,1)',
              [A, study, today],
            ),
            /Only today/,
          );
          await assert.rejects(
            db.query('delete from activities where id=$1', [study]),
            /permission denied|Archive goals/,
          );
        },
      );
      await t.test(
        'close_day is idempotent and assigns one snapshot due two days later',
        async () => {
          await db.query('select close_day($1::date-1)', [today]);
          await db.query('select close_day($1::date-1)', [today]);
          assert.equal(
            await scalar<number>('select count(*)::int as value from user_penalties'),
            1,
          );
          assert.equal(
            await scalar<boolean>(
              'select due_date = user_today(user_id)+2 as value from user_penalties limit 1',
            ),
            true,
          );
          assert.equal(
            await scalar<string>(
              'select day_status as value from daily_summaries where summary_date=$1::date-1',
              [today],
            ),
            'missed',
          );
        },
      );
      await t.test('future recomputation and closing today are rejected', async () => {
        await assert.rejects(db.query('select recompute_day($1::date+1)', [today]), /future date/);
        await assert.rejects(db.query('select close_day($1)', [today]), /day not finished/);
      });
      let code = '';
      await t.test(
        'invite pairing succeeds once and blocks reuse, self-pairing and extra active partner',
        async () => {
          code = await scalar<string>('select create_invite() as value');
          await assert.rejects(db.query('select redeem_invite($1)', [code]), /own code/);
          await login(B);
          await db.query('select redeem_invite($1)', [code]);
          await assert.rejects(db.query('select create_invite()'), /already partnered/);
          await login(C);
          await assert.rejects(
            db.query('select redeem_invite($1)', [code]),
            /invalid or already used/,
          );
        },
      );
      await t.test(
        'paired partners see summaries automatically; raw logs and goals remain private',
        async () => {
          await login(B);
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from daily_summaries where user_id=$1',
              [A],
            ),
            2,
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
          assert.equal(
            await scalar<number>(
              'select count(*)::int as value from user_penalties where user_id=$1',
              [A],
            ),
            1,
          );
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
      await t.test('sharing remains enabled for paired partners', async () => {
        await login(A);
        await db.query('update profiles set share_with_partner=false where id=$1', [A]);
        assert.equal(
          await scalar<boolean>('select share_with_partner as value from profiles where id=$1', [
            A,
          ]),
          true,
        );
        await login(B);
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from user_penalties where user_id=$1',
            [A],
          ),
          1,
        );
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from daily_summaries where user_id=$1',
            [A],
          ),
          2,
        );
      });
      await t.test('profile photos can be read by their owner and active partner', async () => {
        await login(A);
        await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [
          'profile-photos',
          `${A}/avatar.jpg`,
        ]);
        await db.query('update profiles set photo_path=$1 where id=$2', [`${A}/avatar.jpg`, A]);
        await login(B);
        assert.equal(
          await scalar<number>(
            "select count(*)::int as value from storage.objects where bucket_id='profile-photos' and name=$1",
            [`${A}/avatar.jpg`],
          ),
          1,
        );
        await assert.rejects(
          db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [
            'profile-photos',
            `${A}/other.jpg`,
          ]),
          /row-level security/,
        );
        await login(C);
        assert.equal(
          await scalar<number>(
            "select count(*)::int as value from storage.objects where bucket_id='profile-photos' and name=$1",
            [`${A}/avatar.jpg`],
          ),
          0,
        );
        await login(A);
        await assert.rejects(
          db.query('update profiles set photo_path=$1 where id=$2', [`${B}/avatar.jpg`, A]),
          /profiles_photo_path_owner/,
        );
      });
      await t.test(
        'only the owner can complete a dare and disabled penalties create no new dares',
        async () => {
          await login(B);
          assert.equal(
            (
              await db.query(
                "update user_penalties set status='done' where user_id=$1 returning id",
                [A],
              )
            ).rows.length,
            0,
          );
          await login(A);
          await db.query(
            "update user_penalties set status='done', completed_at=now() where user_id=$1",
            [A],
          );
          await db.query('update profiles set penalty_enabled=false where id=$1', [A]);
          await db.query('select close_day($1::date-2)', [today]);
          assert.equal(
            await scalar<number>('select count(*)::int as value from user_penalties'),
            1,
          );
        },
      );
      await t.test('ending partnership removes access and permits re-pairing', async () => {
        await db.query('select end_partnership()');
        await login(B);
        assert.equal(
          await scalar<number>(
            "select count(*)::int as value from partnerships where status='active'",
          ),
          0,
        );
        assert.equal((await scalar<string>('select create_invite() as value')).length, 6);
      });
      await t.test('holidays require advance notice and cap each month at three', async () => {
        await login(A);
        await assert.rejects(
          db.query('select schedule_holiday($1::date)', [today]),
          /one day early/,
        );
        const monthStart = await scalar<string>(
          "select (date_trunc('month',$1::date)+interval '1 month')::date::text as value",
          [today],
        );
        for (const offset of [1, 2, 3])
          await db.query('select schedule_holiday($1::date+$2::integer)', [monthStart, offset]);
        await assert.rejects(
          db.query('select schedule_holiday($1::date+4)', [monthStart]),
          /Only 3 holidays/,
        );
        assert.equal(
          await scalar<number>('select count(*)::int as value from holidays where user_id=$1', [A]),
          3,
        );
        await db.query('select cancel_holiday($1::date+3)', [monthStart]);
        assert.equal(
          await scalar<number>('select count(*)::int as value from holidays where user_id=$1', [A]),
          2,
        );
      });
      await t.test('holiday closure pauses score and dare assignment', async () => {
        await db.exec('reset role;');
        await db.query(
          'update holidays set holiday_date=$1::date-3 where user_id=$2 and holiday_date=(select min(holiday_date) from holidays where user_id=$2)',
          [today, A],
        );
        await login(A);
        assert.equal(
          await scalar<string>('select (close_day($1::date-3)).day_status as value', [today]),
          'holiday',
        );
        assert.equal(
          await scalar<number>(
            'select points as value from daily_summaries where user_id=$1 and summary_date=$2::date-3',
            [A, today],
          ),
          0,
        );
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2::date-3',
            [A, today],
          ),
          0,
        );
      });
      await t.test(
        'Partner Space needs its separate PIN, with server-side verification',
        async () => {
          await login(A);
          await assert.rejects(
            db.query('update profiles set partner_space_enabled=false where id=$1', [A]),
            /Use the Partner Space setting/,
          );
          await assert.rejects(
            db.query('select set_partner_space_enabled(false)'),
            /Set a Partner Space PIN/,
          );
          await assert.rejects(
            db.query(
              "select setup_partner_space_pin('wrong','123456','What was the name of your first pet?','Milo')",
            ),
            /Account password is incorrect/,
          );
          await db.query(
            "select setup_partner_space_pin('account-secret','123456','What was the name of your first pet?','Milo')",
          );
          assert.equal(
            await scalar<string>('select partner_space_pin_question() as value'),
            'What was the name of your first pet?',
          );
          await db.query('update profiles set share_with_partner=true where id=$1', [A]);
          assert.equal(
            await scalar<boolean>('select set_partner_space_enabled(false) as value'),
            true,
          );
          assert.equal(
            await scalar<boolean>('select share_with_partner as value from profiles where id=$1', [
              A,
            ]),
            true,
          );
          await db.query('update profiles set share_with_partner=true where id=$1', [A]);
          assert.equal(
            await scalar<boolean>('select share_with_partner as value from profiles where id=$1', [
              A,
            ]),
            true,
          );
          await assert.rejects(
            db.query('update profiles set partner_space_enabled=true where id=$1', [A]),
            /Use the Partner Space PIN/,
          );
          assert.equal(
            await scalar<boolean>("select set_partner_space_enabled(true,'000000') as value"),
            false,
          );
          assert.equal(
            await scalar<boolean>(
              'select partner_space_enabled as value from profiles where id=$1',
              [A],
            ),
            false,
          );
          for (let i = 0; i < 4; i++)
            assert.equal(
              await scalar<boolean>("select set_partner_space_enabled(true,'000000') as value"),
              false,
            );
          await assert.rejects(
            db.query("select set_partner_space_enabled(true,'654321')"),
            /Too many wrong PINs/,
          );
          await db.exec('reset role;');
          await db.query(
            "update private.partner_space_pins set locked_until=now()-interval '1 second' where user_id=$1",
            [A],
          );
          await login(A);
          assert.equal(
            await scalar<boolean>("select change_partner_space_pin('wrong','654321') as value"),
            false,
          );
          assert.equal(
            await scalar<boolean>("select change_partner_space_pin('milo','654321') as value"),
            true,
          );
          assert.equal(
            await scalar<boolean>("select set_partner_space_enabled(true,'123456') as value"),
            false,
          );
          assert.equal(
            await scalar<boolean>("select set_partner_space_enabled(true,'654321') as value"),
            true,
          );
          await assert.rejects(
            db.query('select * from private.partner_space_pins'),
            /permission denied/,
          );
          await db.exec('reset role; set role anon;');
          await assert.rejects(
            db.query('select partner_space_pin_question()'),
            /permission denied/,
          );
          await login(A);
        },
      );
      await t.test('time goals allow two changes per goal each calendar month', async () => {
        await login(A);
        await db.query('update activities set daily_target=250 where id=$1', [study]);
        await db.query('update activities set daily_target=260 where id=$1', [study]);
        assert.equal(
          await scalar<number>('select time_goal_changes_used($1) as value', [study]),
          2,
        );
        await assert.rejects(
          db.query('update activities set daily_target=270 where id=$1', [study]),
          /twice per month/,
        );
        await db.exec('reset role;');
        await db.query(
          "update goal_time_changes set changed_at=now()-interval '2 months' where activity_id=$1",
          [study],
        );
        await login(A);
        await db.query('update activities set daily_target=270 where id=$1', [study]);
        assert.equal(
          await scalar<number>('select time_goal_changes_used($1) as value', [study]),
          1,
        );
        await db.query("update activities set name='Study well' where id=$1", [study]);
        await db.query('update activities set daily_target=50 where id=$1', [exercise]);
        assert.equal(
          await scalar<number>('select time_goal_changes_used($1) as value', [exercise]),
          1,
        );
        await login(B);
        assert.equal(
          (await db.query('select * from goal_time_changes where user_id=$1', [A])).rows.length,
          0,
        );
      });
      await t.test(
        'partner can replace one pending automatic dare after a missed day',
        async () => {
          await login(B);
          const invite = await scalar<string>(
            "select invite_code as value from partnerships where requester_id=$1 and status='pending'",
            [B],
          );
          await login(A);
          await db.query('select redeem_invite($1)', [invite]);
          await db.query(
            "update user_penalties set status='pending', completed_at=null where user_id=$1",
            [A],
          );
          const card = await scalar<string>(
            "select id as value from penalty_cards where is_system and title='20 extra push-ups'",
          );
          await db.query('update profiles set penalty_enabled=true where id=$1', [A]);
          await db.query('insert into hidden_penalty_cards(user_id,card_id) values($1,$2)', [
            A,
            card,
          ]);
          await login(B);
          await assert.rejects(
            db.query('select give_partner_dare($1::date-1,$2)', [today, card]),
            /unavailable/,
          );
          await login(A);
          await db.query('delete from hidden_penalty_cards where user_id=$1 and card_id=$2', [
            A,
            card,
          ]);
          await login(B);
          await db.query('select give_partner_dare($1::date-1,$2)', [today, card]);
          assert.equal(
            await scalar<string>('select title as value from user_penalties where user_id=$1', [A]),
            '20 extra push-ups',
          );
          assert.equal(
            await scalar<string>(
              'select assigned_by::text as value from user_penalties where user_id=$1',
              [A],
            ),
            B,
          );
          await assert.rejects(
            db.query('select give_partner_dare($1::date-1,$2)', [today, card]),
            /no replaceable dare/,
          );
          await assert.rejects(
            db.query('select give_partner_dare($1::date-3,$2)', [today, card]),
            /closed day your partner missed/,
          );
        },
      );
      await t.test('removed cards cannot become future automatic dares', async () => {
        await login(A);
        await db.query(
          'insert into hidden_penalty_cards(user_id,card_id) select $1,id from penalty_cards on conflict do nothing',
          [A],
        );
        await db.query('select close_day($1::date-10)', [today]);
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from user_penalties where user_id=$1 and source_date=$2::date-10',
            [A, today],
          ),
          0,
        );
        await login(B);
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from hidden_penalty_cards where user_id=$1',
            [A],
          ),
          0,
        );
        await login(A);
        await db.query('delete from hidden_penalty_cards where user_id=$1', [A]);
      });
      await t.test('assigned dares are permanently deleted only by their owner', async () => {
        await login(A);
        await db.query('update profiles set penalty_enabled=true where id=$1', [A]);
        await db.query('select close_day($1::date-20)', [today]);
        await db.query('select close_day($1::date-21)', [today]);
        const pendingId = await scalar<string>(
          'select id as value from user_penalties where user_id=$1 and source_date=$2::date-20',
          [A, today],
        );
        const doneId = await scalar<string>(
          'select id as value from user_penalties where user_id=$1 and source_date=$2::date-21',
          [A, today],
        );
        const points = await scalar<number>(
          'select points as value from daily_summaries where user_id=$1 and summary_date=$2::date-20',
          [A, today],
        );
        await db.query("update user_penalties set status='done' where id=$1", [doneId]);
        await login(B);
        assert.equal(
          (await db.query('delete from user_penalties where id=$1 returning id', [pendingId])).rows
            .length,
          0,
        );
        await login(A);
        assert.equal(
          (await db.query('delete from user_penalties where id=$1 returning id', [pendingId])).rows
            .length,
          1,
        );
        assert.equal(
          (await db.query('delete from user_penalties where id=$1 returning id', [doneId])).rows
            .length,
          1,
        );
        await db.query('select close_day($1::date-20)', [today]);
        await db.query('select close_day($1::date-21)', [today]);
        assert.equal(
          await scalar<number>(
            'select count(*)::int as value from user_penalties where id in ($1,$2)',
            [pendingId, doneId],
          ),
          0,
        );
        assert.equal(
          await scalar<number>(
            'select points as value from daily_summaries where user_id=$1 and summary_date=$2::date-20',
            [A, today],
          ),
          points,
        );
        await db.exec('reset role; set role anon;');
        await assert.rejects(
          db.query('delete from user_penalties where id=$1', [pendingId]),
          /permission denied/,
        );
      });
      await t.test(
        'custom template deletion preserves assigned snapshots and system cards',
        async () => {
          await login(A);
          const card = await scalar<string>(
            "insert into penalty_cards(title,category,is_system,created_by) values('Test custom dare','fun',false,$1) returning id as value",
            [A],
          );
          await db.exec('reset role');
          await db.query(
            "insert into user_penalties(user_id,card_id,title,source_date,due_date) values($1,$2,'Test custom dare',$3::date-25,$3::date-23)",
            [B, card, today],
          );
          await login(B);
          assert.equal(
            (await db.query('delete from penalty_cards where id=$1 returning id', [card])).rows
              .length,
            0,
          );
          await login(A);
          assert.equal(
            (await db.query('delete from penalty_cards where id=$1 returning id', [card])).rows
              .length,
            1,
          );
          const systemCard = await scalar<string>(
            'select id as value from penalty_cards where is_system limit 1',
          );
          assert.equal(
            (await db.query('delete from penalty_cards where id=$1 returning id', [systemCard]))
              .rows.length,
            0,
          );
          await login(B);
          assert.equal(
            await scalar<number>(
              "select count(*)::int as value from user_penalties where user_id=$1 and title='Test custom dare' and card_id is null",
              [B],
            ),
            1,
          );
        },
      );
    } finally {
      await db.close();
    }
  },
);
