-- Assigned dares are independent snapshots. Allow their owner to delete an
-- instance without changing its source card or historical daily summary.
grant delete on public.user_penalties to authenticated;

create policy penalties_delete on public.user_penalties
  for delete to authenticated
  using (user_id = (select auth.uid()));
