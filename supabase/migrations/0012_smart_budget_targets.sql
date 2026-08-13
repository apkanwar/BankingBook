-- Smart Budget Targets: per-category reduction goals, frozen monthly results
-- (streak history), a pro-tier entitlements table, and engine settings on the
-- profile. The engine itself is pure client code (packages/core/src/targets.ts);
-- these tables only hold its user-owned state.

/* ------------------------------------------------------------------ */
/* per-category goals                                                 */
/* ------------------------------------------------------------------ */
-- `baseline_amount`/`baseline_month` snapshot the trailing average at goal
-- creation. The nudge floor is anchored to this fixed baseline, not the moving
-- average, so a complied-with cut ratchets instead of compounding month over
-- month (8%/mo off a moving average is ~63%/yr).
create table category_goals (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users on delete cascade,
  category_id        uuid not null references categories,
  kind               text not null default 'reduce' check (kind in ('reduce','hold')),
  nudge_percent      numeric(5,2) check (nudge_percent between 0 and 100), -- null = profile default
  hard_floor         numeric(12,2) check (hard_floor >= 0),
  min_retain_percent numeric(5,2) not null default 60 check (min_retain_percent between 0 and 100),
  baseline_amount    numeric(12,2) not null check (baseline_amount >= 0),
  baseline_month     date not null check (date_trunc('month', baseline_month) = baseline_month),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (user_id, category_id)
);

/* ------------------------------------------------------------------ */
/* frozen per-month results (streak history)                          */
/* ------------------------------------------------------------------ */
-- One row per goal category per completed month, written once when the month
-- is first seen closed. Frozen so changing the trailing window or nudge later
-- never rewrites past streaks.
create table budget_target_results (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade,
  month         date not null check (date_trunc('month', month) = month),
  category_id   uuid not null references categories,
  target_amount numeric(12,2) not null check (target_amount >= 0),
  actual_amount numeric(12,2) not null check (actual_amount >= 0),
  met           boolean not null,
  created_at    timestamptz not null default now(),
  unique (user_id, month, category_id)
);

create index budget_target_results_user_month
  on budget_target_results (user_id, month);

/* ------------------------------------------------------------------ */
/* entitlements (pro tier)                                            */
/* ------------------------------------------------------------------ */
-- Deliberately NOT a profiles column: profiles_self is `for all`, so a tier
-- there could be self-promoted from any client. This table is client-readable
-- only; the sole writers are service_role (billing webhooks, manual SQL).
-- No row = free tier.
create table entitlements (
  user_id    uuid primary key references auth.users on delete cascade,
  tier       text not null default 'free' check (tier in ('free','pro')),
  expires_at timestamptz,
  source     text, -- 'stripe' | 'revenuecat' | 'manual'
  updated_at timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* engine settings on the profile                                     */
/* ------------------------------------------------------------------ */
-- (0014 relaxes this check to allow 0 = year-to-date and bumps the default
-- to 6 — this file stays as originally applied.)
alter table profiles
  add column if not exists target_window_months int not null default 3
    check (target_window_months between 1 and 12),
  add column if not exists target_nudge_percent numeric(5,2) not null default 8
    check (target_nudge_percent between 0 and 100),
  add column if not exists target_average_method text not null default 'trimmed'
    check (target_average_method in ('trimmed','mean','median'));

/* ------------------------------------------------------------------ */
/* RLS                                                                */
/* ------------------------------------------------------------------ */
alter table category_goals        enable row level security;
alter table budget_target_results enable row level security;
alter table entitlements          enable row level security;

-- Goals are the pro feature's entry point: reads and deletes are owner-only
-- (a lapsed subscriber can still see and remove their data), but creating or
-- editing a goal requires a live pro entitlement — this, not the client
-- paywall, is the real enforcement.
create policy category_goals_select on category_goals
  for select using (auth.uid() = user_id);
create policy category_goals_delete on category_goals
  for delete using (auth.uid() = user_id);
create policy category_goals_insert on category_goals
  for insert with check (
    auth.uid() = user_id
    and exists (select 1 from entitlements e
                where e.user_id = auth.uid() and e.tier = 'pro'
                  and (e.expires_at is null or e.expires_at > now()))
  );
create policy category_goals_update on category_goals
  for update using (auth.uid() = user_id) with check (
    auth.uid() = user_id
    and exists (select 1 from entitlements e
                where e.user_id = auth.uid() and e.tier = 'pro'
                  and (e.expires_at is null or e.expires_at > now()))
  );

-- Results are derived history — owner-only; keeping them writable after a
-- lapse just means streak rows freeze correctly for the months already earned.
create policy budget_target_results_owner on budget_target_results
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- read-only for clients; no insert/update/delete policy on purpose, so only
-- service_role (which bypasses RLS) can grant or revoke pro.
create policy entitlements_read on entitlements
  for select using (auth.uid() = user_id);
