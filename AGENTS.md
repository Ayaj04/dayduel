# DayDuel development rules

## Supabase platform logs

- Platform Log Query usage is the volume of logs scanned by Supabase log searches. Ordinary PostgREST queries, RPC calls, and Realtime messages are separate usage categories. Do not infer the cause of a Log Query spike from app request counts.
- Never poll Supabase platform logs, query them automatically after database operations, migrations, or successful builds, or repeatedly scan the same range.
- First inspect structured application errors, database state, local test output, and relevant Supabase usage metrics. Query platform logs only for a specific unresolved incident.
- When a log search is necessary, start with a 5–15 minute window and restrict project, service, timestamp, and error level before running it. Expand the window only when the first search is insufficient. Never fetch all available logs by default.
- Do not use log queries to monitor usage. Do not add a paid Log Drain or continuous monitoring service.

## Production data and release

- Preserve scoring, historical summaries, rewards, partner privacy, dare hard deletion, and the existing signing identity. Treat Supabase as authoritative; cached values never authorize partner access or calculate rewards.
- Make production schema changes through additive reviewed migrations. Do not reset production or run broad historical cleanup. Verify migration state before applying a new migration.
- Keep secrets, passwords, PINs, tokens, and private notes out of logs and unsecured persistent caches.
- Do not run Gradle clean, delete build caches or native outputs, regenerate the Android project, or rebuild a release APK only to run diagnostics.
