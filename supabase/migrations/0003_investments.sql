-- Investments: the accounts a month's savings go into (TFSA, FHSA, RRSP,
-- non-registered, mutual funds, savings accounts) and the money moved in and
-- out of them. Contributions and withdrawals only — no market values.
--
-- Contribution room is estimated client-side (@bankingbook/core
-- investments.ts) from these rows plus profiles.investment_settings.

create type investment_kind as enum (
  'tfsa', 'fhsa', 'rrsp', 'non_registered', 'mutual_fund', 'savings'
);
create type investment_direction as enum ('contribution', 'withdrawal');
-- 'income': came out of the month's budgeted savings (counts against Unused
-- Money). 'other': a gift, a transfer from elsewhere — budget untouched.
create type investment_source as enum ('income', 'other');

create table investment_accounts (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users on delete cascade,
  name                text not null,
  kind                investment_kind not null,
  institution         text,
  opened_on           date, -- an FHSA's room starts the year it opens
  -- what was in the account when tracking started (not a contribution)
  opening_balance     numeric(12,2) not null default 0 check (opening_balance >= 0),
  -- registered accounts: net contributions from past years, before tracking
  prior_contributions numeric(12,2) not null default 0 check (prior_contributions >= 0),
  archived            boolean not null default false,
  created_at          timestamptz not null default now()
);
create index investment_accounts_user_id_idx on investment_accounts (user_id);

create table investment_transactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  account_id uuid not null references investment_accounts on delete cascade,
  date       date not null,
  amount     numeric(12,2) not null check (amount > 0),
  direction  investment_direction not null default 'contribution',
  source     investment_source not null default 'income',
  note       text,
  created_at timestamptz not null default now()
);
create index investment_transactions_user_id_date_idx on investment_transactions (user_id, date);
create index investment_transactions_account_id_idx on investment_transactions (account_id);

-- A recurring contribution. Changing one "from this month on" ends the row
-- the month before and inserts a new one, so past months keep their amount.
create table investment_recurring (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  account_id   uuid not null references investment_accounts on delete cascade,
  amount       numeric(12,2) not null check (amount > 0),
  day_of_month int not null check (day_of_month between 1 and 31),
  start_month  date not null, -- YYYY-MM-01
  end_month    date,          -- YYYY-MM-01, last month it applies; null = ongoing
  source       investment_source not null default 'income',
  created_at   timestamptz not null default now(),
  constraint investment_recurring_months_are_firsts check (
    date_trunc('month', start_month) = start_month
    and (end_month is null or date_trunc('month', end_month) = end_month)
  )
);
create index investment_recurring_account_id_idx on investment_recurring (account_id);

-- { birthYear, residentSince, rrspEarnedIncome: {"2025": 85000},
--   rrspPensionAdjustment: {"2025": 0}, rrspDeductionLimit: {year, amount},
--   cashAdjustment, trackingStartMonth: "2026-11" }
alter table profiles
  add column investment_settings jsonb not null default '{}'::jsonb;

alter table investment_accounts     enable row level security;
alter table investment_transactions enable row level security;
alter table investment_recurring    enable row level security;

create policy investment_accounts_owner on investment_accounts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Rows must belong to the caller AND point at one of the caller's accounts
-- (a foreign key alone would accept someone else's account id).
create policy investment_transactions_owner on investment_transactions
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from investment_accounts a
                where a.id = investment_transactions.account_id and a.user_id = auth.uid())
  );
create policy investment_recurring_owner on investment_recurring
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from investment_accounts a
                where a.id = investment_recurring.account_id and a.user_id = auth.uid())
  );
