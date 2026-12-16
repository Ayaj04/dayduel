# DayDuel 2.0 release plan

## What changes

The previous daily formula summed goal weights and added 20 for a perfect day. The new server formula normalizes active goal weights: up to 70 for progress, 20 for completed goals, and 10 for a perfect day. The base score is 0–100. A qualifying closed day offers either 5 additional XP or one Dare Choice Token (inventory cap 3). Final daily scores max at 105; a Monday–Sunday week maxes at 735.

For the example of Study 240/240 (weight 30), Exercise 36/45 (20), Meals 3/3 (20), and Gaming 30/60 (10), progress is 66.5, completion is 15, bonus is 0, and the base score rounds to 82. A perfect day is 100 base; choosing XP makes the final score 105. Weekly Duel totals include closed days only. Today’s open score is provisional.

The new rules activate **the first Monday after migration 010 is applied**, using Asia/Kolkata. Existing closed summaries keep their original points and are marked scoring version 1. Daily goal details in an open summary update from the current goal settings; closed summaries are immutable snapshots. Do not modify `dayduel_rules.scoring_starts_on` after activation.

## Database relationships

```mermaid
erDiagram
  profiles ||--o{ daily_summaries : owns
  profiles ||--o{ activities : owns
  activities ||--o{ goal_zero_checkins : confirms
  daily_summaries ||--o| performance_rewards : qualifies
  performance_rewards ||--o| dare_choice_tokens : grants
  daily_summaries ||--o| penalty_windows : misses
  penalty_windows ||--o{ personal_dare_proposals : receives
  dare_choice_tokens ||--o{ personal_dare_proposals : reserves
  penalty_windows ||--o| user_penalties : assigns
  penalty_cards ||--o{ user_penalties : snapshots
```

`daily_summaries.breakdown` is the goal-level aggregate snapshot: names, targets, values, weights, percentages, and status. It has no raw logs, notes, or meal descriptions. Partners can read it only when both have Partner Space enabled and the partnership is active. Personal logs and activities remain owner-only. The existing mandatory sharing rule stays in place; Settings explains the shared fields.

`penalty_windows(user_id,source_date)` and the existing unique key on `user_penalties(user_id,source_date)` enforce one assigned dare per incomplete day. A row lock serializes manual assignment, token proposals, and automatic fallback. The assigned dare stores its own title and description so editing or deleting its card cannot alter it. Deleting an assigned dare does not reopen its window. Existing cards become private by default; owners can share individual cards.

## Live migration review and approval boundary

Before approval, read-only inspection found 2 profiles, 8 goals, 10 logs, 13 summaries (11 closed), 10 assigned dares, 15 dare cards, and 1 partnership. There were no active zero-weight goals or zero-target minimum goals. Supabase Cron was not installed. Local PGlite tests apply 001–010 successfully and exercise the new functions. Migration 011 requires Supabase Cron and cannot be exercised by PGlite.

The user approved the live changes. Migrations were applied on 16 December 2026, in this order:

1. [009_dare_hard_delete.sql](../supabase/migrations/009_dare_hard_delete.sql) grants assigned-dare owners permission to permanently delete their own instance. It deletes no data.
2. [010_dayduel_2_core.sql](../supabase/migrations/010_dayduel_2_core.sql) adds scoring columns and backfills existing summary metadata, adds the new tables and RLS policies, tightens active-goal validation, makes old custom dare cards private, and installs version-routed scoring/assignment RPCs. The 11 closed scores and all assigned dare snapshots remain unchanged. This is a substantial schema and behavior change.
3. [011_dayduel_2_cron.sql](../supabase/migrations/011_dayduel_2_cron.sql) enables `pg_cron` and registers a one-minute database job. The job closes due days, assigns expired windows, and credits expired rewards. This enables autonomous work while both phones are closed. [Supabase Cron installation](https://supabase.com/docs/guides/cron/install) documents the extension and grants; [Cron overview](https://supabase.com/docs/guides/cron) documents job monitoring.

The 11 closed summaries retained a total of 81 points and the same ordered score fingerprint (`3c512534f610194e3491b88d1eaa33e8`) before and after migration. All 13 existing summaries were tagged as version 1; none had its points rewritten. The new rules start on **Monday 21 December 2026**. One Cron job is active and its first observed run succeeded. Supabase security, performance, and health critical checks completed with no issues. No production account was used for destructive testing.

## Verification status

| Check | Status | Evidence and limit |
|---|---|---|
| TypeScript | PASS | `npm run typecheck` completed. |
| Automated tests | PASS | 55 tests; includes isolated PGlite database integration for scoring, RLS, claims, token decline, manual and automatic assignment, closed-app processing, and legacy compatibility. These are local tests, not live user tests. |
| Android JavaScript bundle | PASS | `npm run export:android` produced the Android Hermes bundle. |
| Live database migration | PASS | 009–011 applied; 11 closed scores and fingerprint unchanged. |
| Supabase Cron | PASS | Active one-minute job; first observed run status `succeeded`. [Supabase Cron](https://supabase.com/docs/guides/cron) records runs in `cron.job_run_details`. |
| Android signed APK | MANUAL ACTION REQUIRED | Build requires secure local entry of the existing keystore passwords. The old APK on disk is not this release. |
| Physical Android regression | NOT TESTED | Test on both partners' devices after installing version 2.0.0. |

The post-migration security linter reports no critical issues. It still flags the pre-existing public trigger function `guard_time_goal_changes()` as callable by anonymous users, and Auth leaked-password protection as disabled. The signed-in SECURITY DEFINER RPC warnings include intended client entry points that validate `auth.uid()` and ownership. These warning-level findings were not altered by this feature migration.

## Coordinated Android update

The package ID remains `com.dayduel.app`; the new version is **2.0.0 (code 4)**. Both partners should install code 4 before the activation Monday. Existing code 3 can still call the version-routed RPCs but its score UI assumes the old 100-point model and does not show reward choice or assignment windows after activation.

Run local checks, then build with the existing signing key. Enter signing passwords only at the secure prompts in your own PowerShell terminal:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\dayduel\scripts\build-android-release.ps1 -KeystorePath 'D:\AppKeys\dayduel-release.jks' -KeyAlias dayduel
```

The script compiles, verifies the APK signature against the existing keystore, checks package and version metadata, copies the APK into `D:\dayduel\release`, and writes its SHA-256 checksum. It does not regenerate the keystore or clear Gradle/native caches. Install the verified APK over the current app; account and local app data are retained. Test on two Android devices: login, log partial and at-most goals, close a day, choose a reward, share and edit a dare card, assign and decline a proposal, toggle Partner Space, and verify both partners see the same finalized Duel total. Physical-device results must be recorded separately from local tests.
