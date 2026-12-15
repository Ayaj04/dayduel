# Partner statistics and permanent dare deletion

## Live database review, 15 December 2026

The connected project has migrations 001 through 008, eight assigned dares in
`public.user_penalties`, fourteen system templates and no custom templates in
`public.penalty_cards`. There are two per-user system-card exclusions in
`public.hidden_penalty_cards`. No assigned-dare table has a `deleted_at`,
`is_deleted`, `archived_at`, or `is_archived` column. There are no old
soft-deleted assigned records to clean up.

`hidden_penalty_cards` is an exclusion list for predefined global cards. Its
two existing rows must stay: deleting them would put those cards back in the
users' pools. The app no longer offers a Restore action. A global system card
cannot be deleted by a regular user, because that would affect everyone.

`user_penalties.card_id` points to `penalty_cards` with `ON DELETE SET NULL`.
Deleting an owned custom template preserves other users' independent assigned
dare title and description snapshots. `daily_summaries.is_closed` makes
`close_day` return before assigning a dare again, even after an assigned dare
is deleted.

## Migration requiring approval

The only live change needed is [009_dare_hard_delete.sql](../supabase/migrations/009_dare_hard_delete.sql):

```sql
grant delete on public.user_penalties to authenticated;
create policy penalties_delete on public.user_penalties
  for delete to authenticated
  using (user_id = (select auth.uid()));
```

The migration grants no DELETE access to `anon`, preserves RLS, and allows a
signed-in user to delete only their assigned dare rows. It does **not** delete
existing data, alter scores, change sharing, or change the Partner Space PIN.
Local PGlite integration tests apply this migration and verify owner deletion,
partner denial, anonymous denial, completed-dare deletion, closed-day
idempotency, system-template protection and assigned snapshot preservation.

After the project owner approves applying it to the live project, run the exact
file once in **Supabase Dashboard → SQL Editor**. Do not rerun migrations
001–008. Verify `authenticated` has DELETE on `user_penalties`, `anon` does
not, and `penalties_delete` has `user_id = auth.uid()` in its `USING` clause.
There is no cleanup DELETE to run.

## Android checks after migration and signed build

With Partner Space on and an active partnership, open Today and Duel. Shared
scores should appear without a PIN prompt. The retired four-digit Partner View
PIN has no prompts or routes. Background the app and return; ordinary scores
should stay visible. Turn Partner Space off and verify partner widgets and the
Duel tab disappear, personal screens remain, and Settings can turn it back on
with the existing six-digit server-verified PIN. The partnership should still
be present.

Using dedicated test accounts, delete one pending and one completed assigned
dare; cancel a third deletion. Verify the deleted instances stay absent after
refresh, sign-in, app restart, and on a second device. Delete an owned custom
template and confirm previous assigned snapshots still show their text. A
partner must not be able to delete the other account's assigned dare. The
six-digit Partner Space setting must reject a wrong PIN and direct navigation
to disabled partner-only routes. Do not use real users' dares for deletion tests.
