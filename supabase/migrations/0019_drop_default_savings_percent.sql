-- The single default savings % is gone: goals are per year now
-- (yearly_savings_goals, 0018, backfilled for every year since each account
-- was created). Clients resolve a year without a goal from the other years
-- (@bankingbook/core's savingsGoalForYear) and no longer read this column.
--
-- handle_new_user inserts profiles (id) only, so signup is unaffected.

alter table profiles drop column if exists default_savings_percent;
