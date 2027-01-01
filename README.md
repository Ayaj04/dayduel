# DayDuel

A private Android routine tracker and weekly head-to-head duel for two people. Built from the supplied DayDuel blueprint with Expo SDK 58, React Native, strict TypeScript, Expo Router, Supabase, React Query, Zustand, and StyleSheet.

The app is implemented and uses the configured Supabase project for real accounts. Android release APKs are built locally with the existing signing keystore; see [Local Android build and installation](docs/LOCAL_ANDROID_BUILD.md). Local credentials, build tools, and APK artifacts are excluded from Git.

DayDuel 2.2 Free Plan changes are documented in [the optimization and release review](docs/FREE_PLAN_OPTIMIZATION.md). The connected Supabase project has migrations 001–017. Migrations 015–016 for persistent and extra dares were applied on 28 December 2026; migration 017 for [completed-dare retention](docs/COMPLETED_DARE_RETENTION.md) was applied on 29 December 2026. A signed APK and two-device behavior for these changes have not been verified in this review; the older checkpoints below describe earlier releases.

## Start here on this computer

Dependencies are installed. A portable Node 24 runtime lives in `.tools/` because Node was not originally on PATH. The helper uses it automatically:

```powershell
cd D:\dayduel
.\scripts\dev.cmd web
```

For normal Node installations, use Node 24 LTS and:

```powershell
npm ci
npm run web
```

The web build is a development preview of the Android UI. Notification scheduling and the native time picker require Android. It does not replace the Android app.

## Supabase setup

1. Open [Supabase Dashboard](https://supabase.com/dashboard) → **New project**. Select your organization, choose a project name and database password, select a nearby region, and create the project.
2. Open **Authentication → Sign In / Providers → Email**. Enable email/password. Email confirmation is supported and can stay enabled: signup displays a check-email screen with a resend action, and the confirmation link finishes sign-in. See [Supabase’s email configuration](https://supabase.com/docs/guides/auth/general-configuration).
3. Open **SQL Editor → New query**. Paste and run [001_blueprint.sql](supabase/migrations/001_blueprint.sql) once. This is the original SQL from the supplied document.
4. Run migrations [002–017](supabase/migrations) in numeric order for a new project. For the connected DayDuel project, verify which migrations are already present and apply only the remaining ones in order. Review [the 2.2 release plan](docs/FREE_PLAN_OPTIMIZATION.md), [the persistent dare release notes](docs/PERSISTENT_EXTRA_DARES.md), and [completed dare retention](docs/COMPLETED_DARE_RETENTION.md). Do not rerun earlier migrations.
5. Open **Project Settings → API** (or **Connect → App Frameworks**) for the project URL, then **Project Settings → API Keys** for a **publishable** key. Existing `EXPO_PUBLIC_SUPABASE_ANON_KEY` values remain supported. **Never use the service_role or secret key in this app.**
6. Copy the example locally and fill in the two values:

   ```powershell
   Copy-Item .env.example .env
   ```

   ```dotenv
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

7. Restart Expo after changing `.env`. The file is ignored by Git. Public variables are bundled into the app; database access is enforced by RLS, not by hiding these values.
8. For the standalone Android release, set **Authentication → URL Configuration → Site URL** to `dayduel://auth/callback`. Add these exact **Redirect URLs** (and the web URLs only if using the web preview):

   - `http://localhost:8081/auth/callback`
   - `http://localhost:8081/reset-password`
   - `dayduel://auth/callback`
   - `dayduel://reset-password`

   Add both paths on your deployed web origin or alternate local port too. Expo Go uses its own `exp://…/--/` prefix; use the installed development build for stable native email links. The app handles confirmation and recovery links without depending on a profile being loaded, and removes consumed tokens from web history. Both implicit token links and PKCE code callbacks are supported. The recovery email template must preserve `{{ .ConfirmationURL }}`; see [production password recovery setup](docs/PASSWORD_RECOVERY.md) and [Supabase redirect URL guidance](https://supabase.com/docs/guides/auth/redirect-urls).
9. Create one account on each phone, complete onboarding, turn on Partner Space using its six-digit PIN, and pair via **Settings → Pairing & invitations**. Progress is shared automatically with the active partner.

The SQL enables Realtime on `daily_summaries`, `user_penalties`, `partnerships`, and `profiles`. If it was already enabled in an existing project, do not rerun migration 001 blindly. These migrations target a **new, empty project**.

Free projects may be paused after inactivity. Resume a paused project from the Supabase dashboard before signing in.

## Build and install Android

Expo SDK 58 is the stable release used for this build; native versions are resolved through `expo install`. See the [SDK release notes](https://expo.dev/changelog/sdk-58).

If using the portable runtime in this workspace, enable it for the current terminal first:

```powershell
$env:Path = 'D:\dayduel\.tools\node-v24.23.0-win-x64;' + $env:Path
```

For a standalone signed APK, use the local release script with the original keystore. It loads the project-local SDK and tools, prompts for signing passwords in your own PowerShell terminal, builds the APK, verifies its signature and contents, then copies it to `release/`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\dayduel\scripts\build-android-release.ps1 -KeystorePath 'D:\AppKeys\dayduel-release.jks' -KeyAlias dayduel
```

Follow [Local Android build and installation](docs/LOCAL_ANDROID_BUILD.md) for the exact toolchain, verification-only mode, and installation steps. The release APK runs without Metro or Expo Go. Both phones must use the same Supabase project.

The 1.0.2 keyboard layout update and its required physical Android checks are documented in [Android keyboard layout update](docs/KEYBOARD_LAYOUT.md).
## What is implemented

- Email/password sign-in and sign-up, persisted session, four-step onboarding, unique username feedback, and atomic creation of the profile and four default goals.
- Today’s animated score ring, category goals, quick-add/custom entries, yes/no toggle, activity entries/deletion, goal editing/archiving, and perfect-day confetti.
- Decorative emoji have been replaced with icons or text. Users can optionally select the supplied South Asian character during onboarding or from Profile. Its full-body image appears in the selection card. Transparent, higher-resolution matching poses appear across goals, streaks, dares, timers, the duel and partner views. The home character's pose reflects the day; tapping it opens the relevant goals, progress, holiday or dare screen. The character screen previews all 41 poses. The profile stores the pack ID in the existing `avatar_emoji` column, so another character pack can be added later without changing the profile flow.
- The separate Profile screen shows email, username, display name, biography, character and an optional profile photo. Username, display name and biography can be edited. Profile photos use a private Supabase Storage bucket and signed URLs, with read access for the owner and their active partner.
- Meal names can be added to food entries and appear in the goal’s log history. Eight additional goal categories are available: Health, Work, Reading, Mindfulness, Sleep, Creative, Chores, and Social.
- Each time-based goal may have its target or tracking unit changed twice per calendar month. Its initial creation is free. The database enforces this limit using the profile timezone, starting with migration 006.
- Foreground/startup day closing in order, midnight rollover while open, immutable closed summaries, streaks, a calendar, lifetime history, eight weekly bars, and study-hour totals.
- Pending/completed dares, overdue styling, one-time reveal animation, shared system/custom card pool, permanent deletion of owned assigned dares and custom cards, and per-user removal of predefined cards. Removed predefined cards are excluded from future automatic assignments; already assigned dares keep their saved details.
- A read-only Partner Dares section shows authorized assigned snapshots, Pending/Completed/Expired filters, counts, assignment sources, and separate days awaiting assignment. It disappears when Partner Space is off. No Poke or remote push service is used.
- The Dares screen has a prominent Create dare button and deletion for your own cards. In the Duel screen, a partner can replace one pending automatic dare with a chosen card after a shared, closed missed day; the partner cannot add a second dare for that day.
- Up to three scheduled holidays per month, declared at least one day early. Holidays pause goals, points, and dares while preserving the streak.
- Email password reset from sign-in or Settings. The email link opens a new-password screen.
- Invite creation/copy/redemption, partnership ending, automatic sharing with an active partner, weekly comparison, day bars, stats, and four completed-week result chips.
- A Partner Space switch in Settings hides partner controls and content on that device when off. Turning it back on requires a separate six-digit PIN verified by Supabase. First setup requires the account password; changing this PIN requires its predefined recovery question and answer. Five wrong PIN attempts temporarily lock entry.
- Ordinary shared partner scores and charts are visible while Partner Space is on and the active partner permits sharing. The separate four-digit Partner View PIN has been retired.
- One persisted timer, elapsed time from timestamps, stop/edit/save, timer-source logs, and sub-minute discard.
- Local morning/evening reminders with permission handling, Android notification channel, per-reminder switches and time picker, serialized cancellation/rescheduling, and cancellation on sign-out.
- Error/loading/empty states, pull-to-refresh, accessible control labels, haptics, and reduced-motion-aware animations.

## Rules and implementation choices

- **Scoring:** goal weights total at most 80; all active goals met adds 20. Unallocated weights mean the maximum achievable score is below 100. No activity is ever hard-deleted in the UI.
- **No free empty-day points:** gaming only counts after at least one log exists. Adding 60 minutes to an otherwise empty day with the defaults gives **18 points**: rounded 8 study points plus 10 for staying under the gaming limit.
- **Migration corrections:** migration 002 adds account-serialized goal-budget enforcement, today-only log writes/deletes, archive-only activities, and invite serialization/collision retry. Onboarding is one transaction and starts `last_closed_date` at yesterday, avoiding dares for days before signup. These fixes preserve the original migration and the stated game rules.
- **Dates:** the client uses device-local `yyyy-MM-dd` strings, as locked in the blueprint. The server uses the profile timezone. Onboarding stores the device timezone; keep that device timezone aligned when travelling. There is no offline write queue.
- **Holidays:** scheduling and the three-per-calendar-month limit are enforced in the database. A holiday cannot be added or cancelled after it starts. Its closed summary is marked `holiday`, awards zero points, and is skipped during streak calculation. The server's one-minute Cron job closes due days even when both phones are closed.
- **Partner privacy:** an active partnership, Partner Space enabled, and server-side sharing permission are required for partner summaries and dares. The device PIN does not gate ordinary statistics. Raw logs, notes and goals are never fetched for the partner. RLS remains the account-level boundary.
- **Partner Space PIN:** its password hashes and failed-attempt counters live in a private database schema. Authenticated clients cannot read them or turn Partner Space on with a direct profile update. The six-digit PIN enables the Space setting across devices. Keep the recovery answer, since changing the PIN requires it.
- Seen-dare IDs are scoped to the signed-in account. Timers persist their owner and a stopped timestamp so a stopped-but-unsaved session survives reopening. Signing out discards the device timer.
- The product remains a friendly two-person app. There is no anti-cheat system or group competition. Keep the signup link private; the supplied Supabase auth schema does not impose a global two-account signup cap.
- `APP_NAME` is defined in `src/config.ts`; `app.config.ts` imports it. This dynamic Expo config replaces a static `app.json` to keep the name in one place.
- Extra dependencies are development tools (`typescript`, types, Prettier, Playwright, PGlite), Expo Router/native prerequisites, and `react-dom`/`react-native-web` for local browser verification. No UI kit or alternate app framework was added.

## Checks

```powershell
.\scripts\dev.cmd check
.\scripts\dev.cmd export:android
```

With Node on PATH:

```powershell
npm run check
npx expo install --check
npx expo-doctor
npm run export:android
```

The test suite includes pure scoring/date checks and real SQL/RLS integration checks in PGlite (Postgres compiled to WASM). The latter stubs Supabase’s `auth.uid()`/roles and runs the applicable migrations with their actual API grants. It verifies onboarding, points, holidays, Partner Space PIN enforcement and lockout, time-goal change limits, partner dare replacement and read-only tracking, day close idempotency, dare snapshots and owner-only hard deletion, invite rules, mandatory sharing, private profile photos, removed dare cards, raw-log isolation, and anonymous/destructive access denial. It is not a replacement for a live two-device Supabase/Realtime test.

Verified on 7 December 2026: strict typecheck passed; all 20 unit/database tests passed; Expo dependency versions matched SDK 58; Android/Hermes production export passed. Expo Doctor passed 19 of 20 checks, with only the Git-repository check described below remaining. Playwright with installed Chrome verified sign-in, sign-up validation, four-step onboarding, quick/custom logs and deletion, history breakdown, dare completion/custom cards, invite creation/redemption, locked partner queries, goal creation and boolean toggling, timer persistence after reload, sub-minute discard, edited timer saves, sign-out, and the unconfigured setup screen. The final browser run reported no console errors or unexpected API calls.

Browser checks use intercepted Supabase responses only in an external Playwright test harness. The application contains no demo accounts, seeded personal history, fake backend, or test-only routes. Native hardware-dependent behavior must be tested on Android.

Auth verification (8 December 2026): strict typecheck, all 37 unit/database tests, and the Android/Hermes production export pass. Chrome at 1280×900 and 390×844 verified eight signed-out protected URLs, invalid and valid sign-in, session persistence after reload, onboarding and profile access, sign-out, signup confirmation/resend, confirmation callbacks, recovery with an unavailable profile, password update, and missing/expired links. No unexpected browser console errors occurred. Live requests with the configured public key confirmed email/password signup is enabled, confirmation is required, and anonymous access to private tables and onboarding is denied. The Supabase plugin cannot update Auth URL settings; configure the redirect allowlist above before testing real email delivery.

Existing project advisories remain outside these client Auth changes: [leaked-password protection is disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), [a trigger function has anonymous EXECUTE permission](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), and [authenticated SECURITY DEFINER function grants need review](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). The advisor returned no critical, performance, or health issues; this is not a full review of the existing RPCs.

`.expo/`, `.env`, `.tools/`, native build folders, the release APK, and dependencies are excluded from Git.

## End-to-end checklist for both phones

Database review (17 December 2026): migrations 001–011 are applied to the connected Supabase project. Migration 012 is prepared and tested locally but has not been applied live. The read-only Partner Dares section uses the existing 2.0 dare policies and needs no additional migration. Real email delivery, profile photo selection on Android, the Android deep link, and the new signed-in screens still require a device test.

The signed local APK has been built and installed on one phone. Configure Auth email redirects and production email delivery, then execute the two-phone checklist below. The six-digit Partner Space PIN, reminder delivery, app-kill timer recovery, and live partner Realtime still require Android verification.

1. Sign up A and B, finish onboarding, kill/reopen each app, and verify the session persists.
2. On A create an invite. On B redeem it. Verify a second active partnership is rejected.
3. Pair A and B. Verify B can see A’s summary without a PIN prompt, but no raw entries or notes.
4. Add 60 study minutes on A. On an otherwise empty day, expect 18 points. Verify B sees the updated score after Realtime invalidation.
5. Background B and reopen. Authorized partner values should remain visible without a PIN prompt. For the six-digit Partner Space setting, check five incorrect attempts trigger a 30-second cooldown and changing the PIN requires its recovery answer.
6. Reach study 240, exercise 45, food 3, and gaming ≤60: expect 100 points. Add enough gaming to exceed 60: expect 70. Delete the excess entry: expect 100 again.
7. Add/edit/archive a goal, test the 80-point budget, and toggle a yes/no goal on and off.
8. Leave a day unfinished. Reopen the next day (or use the development-only **Close yesterday now** control). Expect one dare, due two days after assignment. Closing again must not add another. Mark it done and verify the Done tab.
9. Add a custom dare. Verify only its creator can delete it; deleting a pool card must not erase an already-assigned snapshot.
10. Run a timer for more than a minute, kill/reopen, stop, adjust minutes, save, and inspect its `timer` source entry. Check a session under one minute is discarded.
11. Enable a reminder, set it a few minutes ahead, background the development/preview app, and confirm it fires. Toggle it off and verify rescheduling does not create duplicates.
12. Check 360dp and larger Android screens, large font settings, slow/offline error recovery, month/week navigation, and install the final preview APK on both phones.
13. Schedule three holidays in a future month; confirm a fourth and a same-day holiday are rejected. On the holiday, goals and scoring pause. Close the day and confirm the streak continues and no dare is assigned.
14. Set a six-digit Partner Space PIN using the account password and a recovery question. Turn the Space off, confirm partner controls disappear, then verify a wrong PIN cannot turn it on. Turn it on with the correct PIN. Change that PIN using the recovery answer and confirm the old PIN fails. Request a password reset email, open its link on the same device, and set a new password.
15. Add a named meal, check its name in the food log, and create goals in the new categories. Change one time goal twice in the same month and verify a third change is blocked; changing another goal should still work.
16. On A, miss and close a day. On B, open Duel for that week without a PIN, and replace the pending automatic dare with one chosen card. Confirm A sees the chosen dare and B cannot replace it again.
17. Choose the supplied character during onboarding or from Profile. Check that the sticker gallery shows all poses, goal cards match goal names, and tapping the Today character opens the relevant screen without changing its pose. Remove the character from Profile and confirm its stickers disappear from the app.
18. Edit username, display name and biography in Profile. Choose and remove a photo, then check the photo appears for the owner and active partner. In the card pool, remove a predefined dare and confirm it stays absent from future assignments. No Restore action is offered.

## Design reference

The built-in Image Gen tool created [the Today concept](docs/today-concept.png) from the supplied navy/violet/lime palette, Inter typography, circular score, category goal cards, partner strip and five-tab navigation. App controls remain native components; the concept is not rendered as the UI.

Intentional corrections to the generated concept: scores come from the actual formula; progress bars use each category’s color; count goals do not have timers; quick actions wrap beneath goal titles to retain 48dp touch targets; and partner/dare widgets show the account’s actual privacy and pending states. The blueprint’s tokens and behavior take priority over errors or illustrative sample data in the generated reference.

Visual comparison used `view_image` on the reference and final Playwright screenshots. The Browser plugin was unavailable, so installed Chrome was used. Viewports checked: 360×800, 432×960, 1440×1000, plus the concept image’s 841×1870 dimensions. The design-system comparison is faithful to the blueprint, with the responsive/state differences listed above; this is not a pixel-identical reproduction of the illustrative concept.

| Comparison | Result / intentional difference |
| --- | --- |
| Palette | Exact blueprint navy surfaces, lime score, violet controls, and category colors. |
| Typography | Inter 400–700, shared 28/20/16/13 type scale; reference-sized screenshot uses logical UI sizing rather than scaling a bitmap. |
| Score hierarchy | Greeting/date, score chips, centered animated ring, goal completion count. The additional score chip is required by the blueprint. |
| Cards and spacing | 20px cards, thin borders, category strips, shared spacing. Buttons move below titles for touch accessibility. |
| Navigation and icons | All five specified labels, consistent vector icons, lime active state; no additional tabs. |
| Copy and states | Above-fold strings traced to the blueprint or necessary pairing/dare states. Illustrative names, dates, points and streaks become real data. |
| Fixes verified | Removed an SVG origin warning that covered the tabs, compacted partner/dare banners, and fixed timer navigation after reload. No unresolved rendering errors were observed in the checked states. |

The concept-generation brief was a full Android Today screen with no phone bezel: dark `#0B0F1A`, bordered `#141A2B` cards, violet `#7C5CFF` controls, lime `#B6FF3B` ring, Inter typography, greeting/date/streak, points out of 100, goals-met count, partner strip, Study/Exercise/Healthy meals/Gaming cards with quick-add/custom/timer controls as appropriate, and fixed Today/Duel/History/Dares/Settings navigation. It specified 20px radii, 20px outer padding, 48px touch targets, native controls, and no mascot or raster UI assets. Generated with the built-in Image Gen tool; the selected concept is saved at `docs/today-concept.png`.
