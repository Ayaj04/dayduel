# DayDuel 2.1 release review

## Scope

Version 2.1.0 (Android code 5) keeps `com.dayduel.app` and the existing release key. The tab bar now sets its height to 72 dp plus the actual bottom safe-area inset. Expo Router's bundled tab navigator uses that height for scene layout, and its own inset padding is replaced by the matching value in `tabBarStyle`, so the inset is counted once. Screens in tabs keep top and side safe areas; standalone screens also receive the bottom safe area. Keyboard hiding and `adjustResize` remain in place. No native Android configuration change is required.

The Duel screen now shows a dated partner header, compact daily metrics, date selection within the chosen week, and individual expandable goal cards. Historical at-least percentages derive from actual value and target, including version-1 summaries. At-most goals show usage, remaining allowance, and limit status. Detail timelines are requested only when a card opens, 20 entries per page. Partner summary fetching is limited to the visible eight-week range and extends backward only when needed to calculate an uninterrupted current streak.

The Dares screen now has My Dares, Partner Dares, and Dare Pool sections. Partner Dares is read only and appears only while Partner Space is on. It uses the existing `user_penalties` SELECT policy for active, sharing-enabled pairs, and shows assigned snapshots, status counts, due dates, assignment sources, expandable details, and separate days awaiting assignment. The stored deadline is a date, so the UI says "end of day" in the recipient's time zone and uses calendar-day remaining text; it does not invent a deadline hour. Pending snapshots are sorted by nearest due date. Owner-only UPDATE/DELETE policies remain unchanged. Realtime invalidation and a 15-second active-screen refresh cover completion and hard deletion, including DELETE events filtered by RLS. No Poke feature or push service is included. This section needs no new migration beyond the DayDuel 2.0 schema.

## Migration 012

Apply [012_partner_activity_details.sql](../supabase/migrations/012_partner_activity_details.sql) before distributing the 2.1 APK. The production project currently has migrations 001–011. A read-only preflight on 17 December 2026 found 33 logs, 15 summaries, 13 closed summaries totaling 246 points, and no version-2 summaries yet. The new columns and RPC are absent. This migration neither rewrites those records nor changes scoring activation.

| Change | Default and effect |
| --- | --- |
| `profiles.share_activity_details` | `false`; partner entry details remain hidden until the owner turns it on |
| `logs.partner_description` | `NULL`; existing private `note` and meal names are never copied |
| Timeline index | Speeds owner/day/goal lookup without changing rows |
| `partner_goal_details` RPC | Checks authentication, active pairing, both Partner Space switches, owner consent, and goal membership in that day's summary; returns only log time, quantity, source, and explicitly shared description |

Raw `logs` SELECT remains owner-only under its existing RLS policy. The RPC rejects unpaired users, revoked sharing, unavailable goals, and invalid pagination. Realtime profile changes clear detail cache; a ten-second foreground profile refresh covers changes whose events are filtered by RLS. Owner timezone is used to format `logged_at`. The UI labels this **Logged at**, since the schema has no activity occurrence timestamp. For at-least goals, **Target logged at** is the earliest log creation time where valid cumulative entries reach the target; it is not claimed as the activity's real-world completion time. At-most goals have no inferred completion time.

No summary-sharing toggle is added: the existing mandatory summary sharing rule stays in place. Ordinary partner stats remain available without a view PIN. The existing Partner Space enable PIN remains in place.

## Verification before live migration

- TypeScript: passed.
- Automated tests: 62 passed, including PGlite partner dare read-only access, owner completion/deletion, sharing revocation, and recipient-time-zone status tests.
- Android Metro/Hermes export: passed (2,373 modules).
- Git diff whitespace check: passed.
- Real Android three-button and gesture navigation: pending physical-device test.
- Live two-account Realtime/detail-sharing test: pending migration and physical-device test.
- Partner Dares screen layout, realtime delivery, and hard-delete refresh: pending two-device physical test.

## Signed build

After migration 012 is applied, run this command in a PowerShell terminal on the build computer. Enter the two signing passwords only at its local secure prompts:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\dayduel\scripts\build-android-release.ps1 -KeystorePath 'D:\AppKeys\dayduel-release.jks' -KeyAlias dayduel
```

The script runs checks, compiles release code 5 with the existing key, verifies the APK signature and package metadata, compares the key certificate with the prior release certificate, and writes `D:\dayduel\release\DayDuel-v2.1.0.apk` plus `SHA256SUMS.txt`. It does not run `gradlew clean` or delete native artifacts. The same package ID, certificate, and higher version code allow Android to update the installed 2.0 APK in place.

## Device acceptance

1. Install the 2.1 APK over 2.0 without uninstalling; confirm sign-in and existing data remain.
2. Test Today, Duel, History, Dares, and Settings in both three-button and gesture navigation. Check labels, touch targets, status bar, final scroll items, keyboard open/close, and larger font/display scaling.
3. With two paired accounts, confirm ordinary Duel scores and summaries work without a PIN. Turn one Partner Space OFF and confirm partner screens and details disappear; re-enable it with the existing PIN.
4. Confirm details are hidden by default. Enable **Share activity details** for the owner, log study/exercise/meal/gaming/custom sessions, and expand the corresponding partner goal cards. Confirm times say **Logged at** and use the owner's timezone.
5. Confirm private notes and meal names stay hidden. Add an explicit partner description, check that it appears, then clear it and verify it disappears. Turn detail sharing OFF and verify the timeline is removed.
6. Check previous weeks, Today and Yesterday shortcuts, legacy partial percentages, at-most remaining allowance, pagination, new entry Realtime updates, and an empty day.
7. Open Dares → Partner Dares with two paired accounts. Check Pending, Completed, Expired and All; compare counts with assigned rows, including partner-selected and automatic dares. Check an awaiting-assignment day appears separately and **Assign dare in Duel** opens the existing assignment flow. Complete and permanently delete one dare on its owner's phone, then confirm the partner list and counts refresh. Confirm partner cards offer no completion, edit, deletion, or reminder action. Turn either Partner Space switch off and verify the section disappears or shows no private data. Test both Android navigation modes.
