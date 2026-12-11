-- Explicit API grants; row-level security still restricts each user's rows.
revoke all on public.profiles, public.activities, public.logs, public.partnerships, public.daily_summaries, public.penalty_cards, public.user_penalties from anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.activities to authenticated;
grant select, insert, update, delete on public.logs to authenticated;
grant select on public.partnerships, public.daily_summaries to authenticated;
grant select, insert, update, delete on public.penalty_cards to authenticated;
grant select, update on public.user_penalties to authenticated;
