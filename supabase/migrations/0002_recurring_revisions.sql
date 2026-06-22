-- BudgetBee: effective-dated revisions for recurring income/expenses.
--
-- The web store models a recurring item as a SERIES of effective-dated
-- revisions: the state for a given month is the latest revision whose
-- effective_month is <= that month. Editing/deleting from a month onward
-- writes a new revision and leaves earlier months untouched.
--
-- `recurring_templates` (from 0001) is the series anchor / identity.
-- This table holds the per-month revisions. The template's own
-- label/amount/day columns hold the first revision's values so the
-- 0001 NOT NULL constraints stay satisfied without a destructive change.

create table recurring_revisions (
  id              uuid primary key default gen_random_uuid(),
  template_id     uuid not null references recurring_templates on delete cascade,
  effective_month date not null,                       -- first of month (YYYY-MM-01)
  is_active       boolean not null default true,       -- false = deleted from this month onward
  label           text not null,                       -- income "source" or expense "description"
  category_id     uuid references categories,          -- null for income series
  amount          numeric(12,2) not null check (amount >= 0),
  day_of_month    int not null check (day_of_month between 1 and 31),
  created_at      timestamptz not null default now(),
  unique (template_id, effective_month)
);

-- effective_month must be the first of a month so `<=` resolution is unambiguous.
alter table recurring_revisions
  add constraint recurring_revisions_month_is_first
  check (date_trunc('month', effective_month) = effective_month);

create index on recurring_revisions (template_id, effective_month);

/* ------------------------------------------------------------------ */
/* row level security: ownership flows through the parent template     */
/* ------------------------------------------------------------------ */
alter table recurring_revisions enable row level security;

create policy recurring_revisions_owner on recurring_revisions
  for all using (
    exists (select 1 from recurring_templates t
            where t.id = template_id and t.user_id = auth.uid())
  ) with check (
    exists (select 1 from recurring_templates t
            where t.id = template_id and t.user_id = auth.uid())
  );
