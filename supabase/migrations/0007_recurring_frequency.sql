-- How often a recurring contribution repeats. Existing rows stay monthly.
-- Bi-weekly runs every 14 days from start_month + day_of_month; the others
-- step 1, 3, 6 or 12 months from start_month.
--
-- (Whether it comes out of chequing is the existing `source` column:
-- 'income' = subtract from chequing, 'other' = never touched it.)
alter table investment_recurring
  add column frequency text not null default 'monthly'
  check (frequency in ('biweekly', 'monthly', 'quarterly', 'semiannual', 'yearly'));
