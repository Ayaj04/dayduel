import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const A = '00000000-0000-4000-8000-000000000031';
const B = '00000000-0000-4000-8000-000000000032';
const C = '00000000-0000-4000-8000-000000000033';

test(
  'partner detail RPC requires consent and never exposes private notes',
  { timeout: 90_000 },
  async () => {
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
      for (const file of [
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
        '012_partner_activity_details.sql',
      ])
        await db.exec(
          await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'),
        );
      await db.query(
        "insert into auth.users(id, encrypted_password) select id, extensions.crypt('secret', extensions.gen_salt('bf', 6)) from unnest($1::uuid[]) as id",
        [[A, B, C]],
      );
      const login = async (id: string) => {
        await db.exec('reset role; set role authenticated;');
        await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
      };
      for (const [id, name] of [
        [A, 'viewer_a'],
        [B, 'owner_b'],
        [C, 'stranger_c'],
      ] as const) {
        await login(id);
        await db.query(
          "select complete_onboarding($1,$1,'avatar','Asia/Kolkata',array[240,45,3,60]::numeric[])",
          [name],
        );
      }
      await db.exec('reset role');
      await db.query('update profiles set partner_space_enabled=true where id=any($1::uuid[])', [
        [A, B],
      ]);
      await db.query(
        "insert into partnerships(requester_id,partner_id,invite_code,status) values($1,$2,'ABC123','active')",
        [A, B],
      );
      const goal = (
        await db.query<{ id: string }>(
          "select id from activities where user_id=$1 and name='Study'",
          [B],
        )
      ).rows[0]!.id;
      const date = (await db.query<{ date: string }>('select user_today($1)::text as date', [B]))
        .rows[0]!.date;
      await login(B);
      await db.query(
        "insert into logs(user_id,activity_id,log_date,value,note,partner_description,created_at) values($1,$2,$3,120,'private topic',null,now()-interval '2 hours'),($1,$2,$3,120,'secret diary','Public study session',now()-interval '1 hour')",
        [B, goal, date],
      );
      await db.query('select recompute_day($1)', [date]);
      await login(A);
      const call = () =>
        db.query<{
          details: {
            session_count: number;
            entries: { description: string | null }[];
            target_logged_at: string | null;
          };
        }>('select partner_goal_details($1,$2,$3,20,0) as details', [B, date, goal]);
      await assert.rejects(call(), /unavailable/);
      await db.exec('reset role');
      await db.query('update profiles set share_activity_details=true where id=$1', [B]);
      await login(A);
      const result = (await call()).rows[0]!.details;
      assert.equal(result.session_count, 2);
      assert.deepEqual(
        result.entries.map((entry) => entry.description),
        [null, 'Public study session'],
      );
      assert.ok(result.target_logged_at);
      const firstPage = (
        await db.query<{
          details: { session_count: number; has_more: boolean; entries: unknown[] };
        }>('select partner_goal_details($1,$2,$3,1,0) as details', [B, date, goal])
      ).rows[0]!.details;
      assert.equal(firstPage.session_count, 2);
      assert.equal(firstPage.entries.length, 1);
      assert.equal(firstPage.has_more, true);
      const secondPage = (
        await db.query<{ details: { has_more: boolean; entries: unknown[] } }>(
          'select partner_goal_details($1,$2,$3,1,1) as details',
          [B, date, goal],
        )
      ).rows[0]!.details;
      assert.equal(secondPage.entries.length, 1);
      assert.equal(secondPage.has_more, false);
      await assert.rejects(
        db.query('select partner_goal_details($1,$2,$3,20,0)', [B, date, A]),
        /unavailable/,
      );
      assert.equal(JSON.stringify(result).includes('private topic'), false);
      assert.equal(JSON.stringify(result).includes('secret diary'), false);
      assert.equal((await db.query('select * from logs where user_id=$1', [B])).rows.length, 0);
      await login(C);
      await assert.rejects(call(), /unavailable/);
      await db.exec('reset role');
      await db.query('update profiles set share_activity_details=false where id=$1', [B]);
      await login(A);
      await assert.rejects(call(), /unavailable/);
      await db.exec('reset role');
      await db.query(
        'update profiles set share_activity_details=true, partner_space_enabled=false where id=$1',
        [B],
      );
      await login(A);
      await assert.rejects(call(), /unavailable/);
    } finally {
      await db.close();
    }
  },
);
