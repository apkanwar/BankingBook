-- Savings goals become yearly. A month without its own override used to fall
-- back to the single profiles.default_savings_percent, so changing it to set
-- next year's goal silently rewrote every past month's numbers. Goals now live
-- per year, stored on the profile like quick_actions / merchant_rules (small,
-- per-user, read and written as a whole):
--
--   { "2026": 35, "2027": 40 }
--
-- A year without an entry carries over the nearest earlier year's goal
-- (@bankingbook/core's savingsGoalForYear). default_savings_percent stays as
-- the fallback for years before the first entry; clients stop writing it.
--
-- RLS already scopes profiles to the owner, so no extra policy is needed.

alter table profiles
  add column if not exists yearly_savings_goals jsonb not null default '{}'::jsonb;

-- Pin every year since the account was created, through this one, to the
-- default those years have been calculated with, so they keep their numbers.
-- Existing entries win (the right side of ||), and only empty maps are filled,
-- so re-running is harmless.
update profiles p
set yearly_savings_goals = (
  select jsonb_object_agg(y::text, p.default_savings_percent)
  from generate_series(
    least(extract(year from p.created_at)::int, extract(year from now())::int),
    extract(year from now())::int
  ) as y
) || p.yearly_savings_goals
where p.yearly_savings_goals = '{}'::jsonb;
