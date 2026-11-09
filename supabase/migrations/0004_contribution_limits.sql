-- CRA contribution limits, editable without an app release.
--
-- The apps read this table and merge it over the limits built into
-- @bankingbook/core (packages/core/src/investments.ts), which are only the
-- fallback when this table can't be read.
--
-- To publish a new year, add a row in the Table Editor, e.g.
--   insert into contribution_limits (kind, year, amount) values ('tfsa', 2027, 7000);
-- A year with no row uses the latest year before it, so FHSA's fixed
-- amounts need only their 2023 rows until the law changes them.

create table contribution_limits (
  kind       text not null check (kind in (
               'tfsa',               -- TFSA annual dollar limit
               'rrsp_dollar',        -- RRSP dollar limit (cap on 18% of earned income)
               'fhsa_annual',        -- FHSA annual participation room
               'fhsa_lifetime',      -- FHSA lifetime limit
               'fhsa_carry_forward'  -- FHSA unused room that carries into a year
             )),
  year       int  not null check (year between 2009 and 2200),
  amount     numeric(12,2) not null check (amount >= 0),
  note       text,
  updated_at timestamptz not null default now(),
  primary key (kind, year)
);

-- Keep updated_at honest when a row is edited in the dashboard.
create function public.touch_contribution_limits()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger contribution_limits_touch
  before update on contribution_limits
  for each row execute function public.touch_contribution_limits();

-- Signed-in users read it; there are no write policies, so only the
-- dashboard / service role can change it.
alter table contribution_limits enable row level security;
create policy contribution_limits_read on contribution_limits
  for select to authenticated using (true);

insert into contribution_limits (kind, year, amount) values
  ('tfsa', 2009, 5000), ('tfsa', 2010, 5000), ('tfsa', 2011, 5000), ('tfsa', 2012, 5000),
  ('tfsa', 2013, 5500), ('tfsa', 2014, 5500),
  ('tfsa', 2015, 10000),
  ('tfsa', 2016, 5500), ('tfsa', 2017, 5500), ('tfsa', 2018, 5500),
  ('tfsa', 2019, 6000), ('tfsa', 2020, 6000), ('tfsa', 2021, 6000), ('tfsa', 2022, 6000),
  ('tfsa', 2023, 6500),
  ('tfsa', 2024, 7000), ('tfsa', 2025, 7000), ('tfsa', 2026, 7000),
  ('rrsp_dollar', 2020, 27230), ('rrsp_dollar', 2021, 27830), ('rrsp_dollar', 2022, 29210),
  ('rrsp_dollar', 2023, 30780), ('rrsp_dollar', 2024, 31560), ('rrsp_dollar', 2025, 32490),
  ('rrsp_dollar', 2026, 33810), ('rrsp_dollar', 2027, 35390),
  ('fhsa_annual', 2023, 8000),
  ('fhsa_lifetime', 2023, 40000),
  ('fhsa_carry_forward', 2023, 8000);
