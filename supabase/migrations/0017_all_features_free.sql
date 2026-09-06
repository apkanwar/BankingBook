-- Everything is free: the pro tier is gone.
--
-- 0012 made category_goals insert/update require a live `entitlements` row —
-- that RLS check, not the client-side ProGate, was the real paywall. Replacing
-- those policies with a plain owner check is the load-bearing part of this
-- migration: without it, goal writes fail for every user who was never granted
-- pro, and the Budget Targets screen silently stops saving.
--
-- Order matters — drop the policies that reference `entitlements` before the
-- table itself.

drop policy if exists category_goals_insert on category_goals;
drop policy if exists category_goals_update on category_goals;

create policy category_goals_insert on category_goals
  for insert with check (auth.uid() = user_id);
create policy category_goals_update on category_goals
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Nothing reads this any more. It only ever held tier/expiry/source, all of
-- which are now meaningless; no other table references it.
drop policy if exists entitlements_read on entitlements;
drop table if exists entitlements;
