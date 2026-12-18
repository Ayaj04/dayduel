# DayDuel 2.2 Free Plan review and release gate

## What the usage number means

The reported 30.75 GB of 100 GB is **Supabase platform Log Query** usage. It measures scanned log data when a person or tool searches Supabase logs. Ordinary app requests, database storage, egress, and Realtime messages are separate usage categories. Supabase's [Log Query](https://supabase.com/docs/guides/platform/manage-your-usage/logs-query), [Logs Ingest](https://supabase.com/docs/guides/platform/manage-your-usage/logs-ingest), and [logs overview](https://supabase.com/docs/guides/platform/manage-your-usage/logs) document the distinction. No platform-log query was used for this audit.

No automated platform-log search was found in repository scripts, app code, Windows tasks named DayDuel/Supabase/Antigravity, local Antigravity workflow/configuration files, or the connected ChatGPT automations list (zero tasks). The earlier spike's cause is **unconfirmed**. External Antigravity sessions or tools outside these local files cannot be audited from this workspace. [AGENTS.md](../AGENTS.md) now forbids repeated/broad log scans and requires a filtered 5–15 minute incident window. No Log Drain or paid service was added.

## Baseline and implementation checklist

The read-only live database check on 18 December 2026 found approximately 14.3 MB of database data, estimates of 46 logs, 17 summaries and two assigned dares, one active one-minute DayDuel Cron job, and 2,934 successful runs within the available recent history. Migration 012 and its partner-detail RPC were still absent. The connected tools did not expose a Log Query or egress time series, so the reported 30.75 GB is the only Log Query baseline; no direct savings claim can be made yet.

A separate read-only live security check confirmed RLS remains enabled on summaries, logs, assigned dares, rewards, windows, tokens and proposals. Owner/partner access was also exercised in the local SQL integration tests. A two-account live check is still required after migration.

| Finding | Change |
| --- | --- |
| Root Realtime channel watched eight tables without row filters, even when a tab was inactive | Own events are now filtered to the current user and current screen; partner events use a separate active-screen channel filtered to the current partner. Channels stop in background. |
| Today loaded every assigned dare and several unused DayDuel 2 lists | Today uses an exact pending-dare count; rewards and available tokens load only where used. The partner widget loads one day of partner summaries. |
| Own summaries were paged over all history on Today and Duel | Recent 64-day chunks load, extending backward only for an unbroken current streak. The selected History month and eight chart weeks use bounded reads after migration 013. |
| History needed all-time totals | Migration 013 adds a read-only owner-scoped aggregate; until deployed, History falls back to the previous full read. |
| Personal dares loaded every assigned record | My Dares fetches pending or completed records 25 at a time with a Load more control. Partner Dares keeps its all-time counts for now. |
| The app re-ran day reconciliation on every foreground return and invalidated many unrelated keys | Reconciliation is deduplicated, throttled to five minutes on the same day, and refreshes only score/reward/window/token/history keys. Manual pull refresh remains immediate. |
| Stale asynchronous reads could restore a deleted dare | Deletion now cancels in-flight list reads, removes the record from all paged caches, then refreshes the affected lists and badge. |
| No durable app-specific diagnostic summary | Migration 013 adds sanitized, private, deduplicated diagnostic counts. The client sends only a module, operation, safe error code, severity and version, at most five attempts per session and one per code per 15 minutes. |
| Cron execution records would grow indefinitely | Migration 014 adds a daily bounded cleanup of only expired diagnostics and this app's own Cron run details. The one-minute scoring job remains unchanged. |

## Fetch and cache rules

TanStack Query is still the only query manager. Default freshness is 60 seconds, retry is at most twice with bounded backoff for transient failures, 429 responses are not retried automatically, and mutations never retry. Aborted, authorization, and validation failures are not retried. Successful actions invalidate specific keys. Supabase remains authoritative for scoring, rewards, deadlines and permissions; no offline write queue was introduced.

| Data | Fetch/retention |
| --- | --- |
| Profile and authorization | Required after login; 30-minute cache freshness, foreground and Realtime revalidation. Memory only because it controls partner access. |
| Personal activities and holidays | Fetch on relevant screen; 60-second freshness. Account-scoped local snapshot, capped at 50 records/256 KB and 24 hours. |
| Personal recent scores | Fetch on Today/Duel; 120-second freshness and 24-hour memory retention. Server query covers 64 days at a time and extends for a current streak. |
| Personal History | Fetch selected month plus recent chart weeks; 30-minute freshness. Account-scoped local snapshot capped at 120 rows/256 KB and seven days; full-history fallback before migration 013. |
| My Dares | Fetch only the chosen pending/completed section, 25 records per page; 60-second freshness and memory cache. |
| Dare Pool | Fetch when opened; 15-minute freshness, memory only because partner cards may be present. |
| Partner data | Fetch only while Partner Space and relevant view are active; 60-second freshness except partner consent profile, which revalidates every 10 seconds while visible. Memory only, with immediate query cancellation/removal on Partner Space OFF or relationship changes. |
| Partner goal details | Fetch only after a goal card expands, 20 entries per page; memory only. |

Persistent snapshots contain no partner rows, notes, PINs, passwords or auth tokens. They are keyed by authenticated account and cleared on sign-out or account change. Query keys are also account-scoped; the whole Query cache is cleared on those transitions. A saved snapshot can render personal data while a fresh server read runs, but it never authorizes a partner view or determines a reward.

## Realtime, Cron and security

Realtime listens only in the foreground. The root channel subscribes to relevant own rows for the active screen. A separate partner channel is present only for an active partner view and respects both Partner Space switches and current sharing consent. Profile consent remains checked every 10 seconds while a partner view is visible because RLS can hide the event that revokes access. Partner Dares also refreshes once per minute while open to catch DELETE events that do not carry filterable old-row data. These are ordinary database reads, **not Log Query scans**.

The existing one-minute Cron still closes due days and resolves expired reward/assignment windows. Its current functions already limit eligible windows to 100 per tick and use row locking plus status checks. Migration 014 adds a partial index for the exact eligible reward deadline query. It does not alter scoring, time zones, assignment deadlines or the scoring job schedule. The daily cleanup deletes at most 500 diagnostics older than 30 days and 2,000 run-detail rows older than seven days for the DayDuel jobs. It does not touch goals, logs, summaries, rewards, tokens or dares.

Important history already lives in `daily_summaries`, `performance_rewards`, `dare_choice_tokens`, `penalty_windows`, `personal_dare_proposals`, and `user_penalties`. A separate `activity_events` table would duplicate these records and could retain permanently deleted dare content, so none was added. The new `diagnostic_events` table stores no raw message, URL, stack, user input or private note. Authenticated clients cannot SELECT/INSERT/UPDATE it directly. Its narrow `report_diagnostic` RPC validates fields, deduplicates and limits submissions; it runs in a separate transaction after a failed app action. The read-only `history_overview` RPC runs with caller RLS and computes only the signed-in user's data. Existing partner RLS and scoring functions remain unchanged.

## Migration order and recovery

**Live state:** 001–011 applied; 012–014 not applied as of this review. Do not distribute a new APK before applying and verifying 012, 013 and 014 in order. The existing installed APKs remain compatible with these additive migrations. Migration 012 enables opt-in partner activity details; 013 adds the owner-only history aggregate and diagnostic table/RPC; 014 adds a reward-deadline index and a daily cleanup job. Local PGlite tests cover 012 and the 013/014 privacy, aggregation and retention behavior. No production data rewrite or reset is required.

Before applying, record the current schema and job list. After each migration, confirm its objects, privileges and row counts. If 014 causes trouble, unschedule `dayduel-free-plan-retention`; keep the scoring job running. If 013 causes trouble, the app's History RPC fallback preserves access; disable diagnostic submissions in the client release if needed and retain the table for review rather than deleting it. These are additive changes, so an older APK continues to work. Android cannot normally install a lower versionCode over a newer one; a client rollback needs a new build with a higher code and the same release key.

## Verification and measurements

- `npm run check`: TypeScript and 65 tests passed, including SQL scoring/RLS, partner-detail consent, dare deletion, history totals, diagnostic access and cleanup.
- `npm run export:android`: passed; 2,377 modules bundled. This verifies Metro/Hermes compilation, not a signed native APK.
- The local development client exposes `globalThis.dayduelRequestMetrics.reset()` and `.snapshot()`. It counts auth, RPC, REST and storage HTTP attempts/success/failure without recording paths, query strings, identities or payloads. Realtime WebSocket messages and platform Log Query use are separate metrics.
- To compare releases, reset the counter, perform the same startup/tab/date/dare navigation sequence on each version with the same account and network, then record the snapshot. Repeat after a cold start, with fresh cache, expired cache, and background return. The previous APK predates this counter, so a controlled before/after **device** request count is not yet available; no percentage saving is claimed.
- After deployment, compare Supabase's separate Log Query, Logs Ingest, database size, egress and Realtime usage charts over several equivalent days. Do not poll platform logs to monitor those charts.
- Two-account physical tests remain required for consent revocation, partner Realtime, previous weeks, partner detail pagination, manual/automatic dare assignment, and hard-delete disappearance. Test logout/account switching and network interruption. No new APK has been signed by this review.

## Signed Android release

The prepared version is 2.2.0, Android code 6, package `com.dayduel.app`. It is configured to use the existing Supabase project and release key. After migrations and device testing, run this exact command in local PowerShell and enter the signing passwords only at its secure prompts:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\dayduel\scripts\build-android-release.ps1 -KeystorePath 'D:\AppKeys\dayduel-release.jks' -KeyAlias dayduel
```

The existing script checks, builds, verifies the APK signature and metadata, compares the signing certificate, and writes the release APK/checksum under `D:\dayduel\release`. It does not run `gradlew clean` or delete native build outputs. Do not claim the 2.2 APK is installed or signed until that script succeeds and the physical update test passes.
