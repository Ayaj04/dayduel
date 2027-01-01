# DayDuel project context

Reviewed 28 December 2026. This is a working map for future feature changes. Read the current code and migration state again before changing behavior; older release notes preserve the state at their own review dates.

## Current state

- `main` is the current branch. Version 2.2.1 includes persistent and extra dares in migrations 015–016, their UI, API, types, tests, and release notes.
- `package.json`, `app.config.ts`, and `android/app/build.gradle` specify version **2.2.1**, Android version code **7**, and package `com.dayduel.app`. Keep the existing signing certificate for an installable update.
- The connected Supabase project matches the URL configured in the local `.env`. Its migration history records **001–017**. Migrations 015–016 were applied on 28 December 2026; 017 was applied on 29 December 2026. Postflight confirmed the extra-dare rules and completed-dare retention. The scoring switch is **21 December 2026**. Two DayDuel Cron jobs are registered: the one-minute scoring/expiry job and daily operational cleanup.
- `./scripts/dev.cmd check` passed on the working tree: strict TypeScript and **70 tests**, including PGlite SQL/RLS integration. This does not establish Android device behavior or a signed 2.2.1 APK.

## Product and runtime

DayDuel is a private, two-person Android routine tracker. Each person logs daily goals, sees a score and history, and can pair for a weekly duel and dares. The app uses Expo SDK 58, React Native, Expo Router, strict TypeScript, TanStack Query, Zustand, and Supabase Auth/Database/Realtime/Storage. `src/theme/tokens.ts` is the current coral/teal/dark palette; the older navy/lime design reference in `README.md` is historical.

| Area | Main entry points | Behavior |
| --- | --- | --- |
| Navigation and services | `app/_layout.tsx`, `app/(tabs)/_layout.tsx` | Session/profile gates, protected routes, five tabs, foreground day sync, Realtime, reminders. Duel tab appears only with Partner Space on. |
| Auth and onboarding | `src/hooks/useSession.tsx`, `src/hooks/useAuthLink.ts`, `src/components/AuthForm.tsx`, `app/onboarding.tsx` | Persisted email/password session, confirmation and reset deep links, atomic profile plus four default goals. On account change/sign-out, clear query cache, personal snapshots, timer, and reminders. |
| Today and goals | `app/(tabs)/today.tsx`, `app/goals/*`, `app/activity/[id].tsx`, `src/hooks/useData.ts` | Goal progress, quick/custom logs, zero check-ins, goal editing/archiving, entry details, reward choice, score refresh. |
| Timer and holidays | `app/timer.tsx`, `src/store/timerStore.ts`, `app/holidays.tsx` | One account-owned persisted timer; sub-minute sessions discarded. Holiday scheduling and cap enforced by database RPCs. |
| Duel and partner details | `app/(tabs)/duel.tsx`, `src/hooks/usePartnerState.ts`, `src/components/PartnerGoalsSection.tsx` | Closed weekly totals, shared goal snapshots, opt-in paged entry timeline, pool assignment and token proposal. |
| Dares | `app/(tabs)/dares.tsx`, `src/components/PartnerDares.tsx`, `src/api/penalties.ts` | Own pending/completed dares, hard deletion, card pool, partner dare list, and extra-dare assignment. |
| History and settings | `app/(tabs)/history.tsx`, `app/(tabs)/settings.tsx`, `app/profile.tsx` | Month heatmap, eight-week chart, lifetime aggregate, privacy controls, pairing, PIN, photos, reminders. |

The client uses device-local `yyyy-MM-dd` dates (`src/lib/dates.ts`); the server calculates the user's day from `profiles.timezone`. Onboarding saves the detected timezone. Keep them aligned when traveling. There is no offline write queue.

## Data and authority

- `src/lib/supabase.ts` creates the client from Expo public URL and publishable/legacy anon key. Auth persists in AsyncStorage. Never put a service-role key in the app.
- `src/api/*` contains reads, writes, and RPC calls. TanStack Query keys and freshness are in `src/lib/query.ts`. `src/hooks/useDayCloser.ts` closes missed dates oldest first, recomputes today, and reconciles expired 2.0 windows; database Cron also works when phones are closed.
- The database owns scoring, closed historical summaries, reward inventory, assignment windows, deadline processing, PIN verification, and access control. `daily_summaries.breakdown` is an aggregate goal snapshot. Closed summaries are immutable for scoring purposes. Client `src/lib/scoring.ts` provides legacy/day-display helpers; the active 2.0 score formula lives in migration 010.
- Before 21 December 2026, version-1 scoring assigns goal weights up to 80 and a 20-point perfect-day bonus. From that date, version-2 scoring normalizes active weights into 70 progress points, 20 completion points, and a 10-point perfect-day bonus. A qualifying closed 100-point day offers +5 XP or a Dare Choice Token (cap 3); unused reward defaults to XP. Final score can be 105. Weekly points count closed days only. Historical version-1 scores must not be recalculated.
- Main tables: `profiles`, `activities`, `logs`, `partnerships`, `daily_summaries`, `holidays`, `penalty_cards`, `hidden_penalty_cards`, `user_penalties`, `goal_zero_checkins`, `performance_rewards`, `penalty_windows`, `dare_choice_tokens`, `personal_dare_proposals`, `dayduel_rules`, and sanitized `diagnostic_events`. The PIN hashes are in `private.partner_space_pins`; profile photos are in private Storage.
- Regular partner scores/dares require an active partnership and both Partner Space switches. Summary sharing is mandatory while paired. Raw goals/logs/notes remain owner-only under RLS. Partner activity details require a separate owner opt-in and the `partner_goal_details` RPC; only explicit `partner_description` text is shared. Do not use client cache to authorize partner access.
- The six-digit Partner Space PIN is server verified with attempt lockout and recovery-answer change. It controls enabling the setting, not every partner statistic view. Assigned dare deletion is owner-only and permanent; its source card and historical summary remain independent.
- Query cache is in memory. Account-scoped AsyncStorage snapshots exist only for personal activities, holidays, and selected history (`src/lib/personalCache.ts`); never store partner rows, secrets, private notes, or reward authority there. Realtime channels are foreground/screen scoped; profile consent is revalidated while partner views are open. `src/lib/diagnostics.ts` sends limited sanitized error codes, not messages or URLs. Platform Log Query usage is separate from app HTTP counts.

## Dare versions and rollout status

- Migration 010 introduced 24-hour partner assignment windows, automatic fallback, token proposals, and copied assigned-dare text. A normal incomplete day has at most one assigned dare. Owner completion/deletion and partner read access are covered by RLS and tests.
- Migration 015 keeps assigned dares pending after their due date and introduces `partner_extra` assignments via `give_extra_partner_dare(uuid)`. Extra dares stack beside the ordinary incomplete-day assignment and do not claim a missed goal.
- Migration 016 blocks another pending dare with the same card or normalized title, including concurrent assignments. Automatic selection excludes pending cards, prefers unused cards, then the least recently assigned completed card; it skips when no eligible card remains. Existing records are preserved.
- The 2.2.1 client calls the new RPC. **Migrations 015–016 are applied in production.** Verify the live state again before distributing the client. `supabase/verify_dare_migrations.sql` is a read-only object/count check. Two-device behavior and the signed 2.2.1 APK remain unverified in this review. Do not reset production or run historical cleanup.
- Migration 017 deletes completed assigned dares older than ten days in batches of 100 through the existing daily cleanup job. Future completion times are stamped by the server. On 29 December 2026, one bounded catch-up run removed two eligible completed dares; pending dares, summaries, and rewards stayed unchanged. See `docs/COMPLETED_DARE_RETENTION.md`.

## Change and verification workflow

1. Start at the route/component, trace through hook → `src/api` → SQL/RLS, and update `src/types/db.ts` for schema/RPC changes. Check both owner and partner views, date/timezone behavior, cache invalidation, and old-APK compatibility.
2. For production schema changes, inspect deployed migrations and relevant tables first. Write additive, reviewed migrations in order, preserve historical scores/rewards/dares, and verify object state and row counts after applying. Never use broad platform-log searches as a routine check.
3. Run `./scripts/dev.cmd check` for typecheck and tests. PGlite tests in `tests/database*.test.ts`, `partnerDetails.test.ts`, and `freePlanMigration.test.ts` cover SQL grants, RLS, scoring, privacy, rewards, and assignment. Pure tests cover date/scoring helpers, avatars, auth links, UI calculations, request efficiency, and dare reasons. `./scripts/dev.cmd export:android` checks the Android JS/Hermes bundle when needed.
4. The maintained `android/` project and local signed-APK script are the release workflow. Keep the package ID and original keystore/certificate, advance version name and code together, and verify the APK before installation. Avoid Gradle clean, deleting native outputs, or regenerating Android just for diagnostics. Physical two-device checks remain necessary for links, notifications, PIN, partner Realtime, detail sharing, navigation insets, and upgrade behavior.

See `README.md` for setup, `docs/DAYDUEL_2_RELEASE.md` and `docs/DAYDUEL_2_1_RELEASE.md` for prior release decisions, `docs/FREE_PLAN_OPTIMIZATION.md` for query/cache limits, `docs/PERSISTENT_EXTRA_DARES.md` and `docs/COMPLETED_DARE_RETENTION.md` for dare rules, and `docs/LOCAL_ANDROID_BUILD.md` for the local signing procedure. Those documents describe checkpoints; use the migration history and current working tree for current state.
