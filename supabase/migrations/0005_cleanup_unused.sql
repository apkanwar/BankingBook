-- BudgetBee: drop unused tables/columns to keep storage lean.
--
-- Why each is safe to remove (the web app never reads or writes them):
--   income          → redundant. ALL income is modelled as a recurring series,
--                     stored in recurring_templates (type='income') + revisions.
--   savings         → redundant. Monthly savings is derived from the savings %
--                     (profiles.default_savings_percent / month_settings), not stored.
--   savings_goals   → unused. No savings-goals feature is built.
--   receipts        → unused. The AI screenshot pipeline was replaced by free
--                     CSV/OFX import. (Re-add later if a Pro-tier AI parser ships.)
--
-- Expense columns that were never populated are dropped too (one-time expenses
-- are the only rows in `expenses`; recurring → templates, plan payoffs →
-- payment_plan_payments).

alter table expenses
  drop column if exists receipt_id,
  drop column if exists recurring_template_id,
  drop column if exists payment_plan_id;

drop table if exists savings;
drop table if exists savings_goals;
drop table if exists income;
drop table if exists receipts;

drop type if exists receipt_status;
