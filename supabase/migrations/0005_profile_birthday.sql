-- The user's birthday, set on the Profile page. TFSA room starts the year
-- they turn 18, so Investments reads the year from it. Optional; profiles'
-- existing owner-only RLS covers it.
alter table profiles
  add column birthday date
    check (birthday is null or birthday between '1900-01-01' and current_date);
