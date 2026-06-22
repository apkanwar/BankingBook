-- Payment plans gain an optional trip window + a category per cost item, and a
-- per-plan exclusion list so in-range expenses can be pulled into the "real
-- cost" of a trip while letting the user drop ones that weren't trip-related.

alter table payment_plans
  add column if not exists start_date date,
  add column if not exists end_date   date;

alter table payment_plan_items
  add column if not exists category_id uuid references categories;

-- An expense row whose trip inclusion is flipped from its type default:
-- one-time expenses count toward a trip by default, recurring ones don't, so
-- this set holds the exceptions (a dropped one-time, or an opted-in recurring).
-- `expense_ref` is a free-form row id, not an FK, because recurring rows are
-- keyed by their template id rather than an expenses PK.
create table if not exists payment_plan_expense_overrides (
  plan_id     uuid not null references payment_plans on delete cascade,
  expense_ref text not null,
  primary key (plan_id, expense_ref)
);

alter table payment_plan_expense_overrides enable row level security;

-- ownership flows through the parent plan, mirroring plan_items / plan_payments
create policy plan_overrides_owner on payment_plan_expense_overrides
  for all using (
    exists (select 1 from payment_plans p
            where p.id = plan_id and p.user_id = auth.uid())
  ) with check (
    exists (select 1 from payment_plans p
            where p.id = plan_id and p.user_id = auth.uid())
  );
