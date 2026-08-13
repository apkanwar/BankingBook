-- The trailing-window setting gained a "year to date" mode, encoded as 0
-- (core's WINDOW_YTD sentinel). 0012 shipped with `between 1 and 12`, so
-- saving YTD violated profiles_target_window_months_check — relax it, and
-- bump the default window from 3 to 6 months.
alter table profiles
  drop constraint if exists profiles_target_window_months_check;
alter table profiles
  add constraint profiles_target_window_months_check
    check (target_window_months between 0 and 12);
alter table profiles
  alter column target_window_months set default 6;
