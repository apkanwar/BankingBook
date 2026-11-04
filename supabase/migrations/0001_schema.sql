-- BankingBook schema.
--
-- One baseline that replaces the incremental migrations 0001–0020: the whole
-- schema as it stands, so a fresh project is one `supabase db reset` away.
-- System categories live in ../seed.sql.
--
-- Every user-owned table cascades from auth.users, so deleting an account
-- (public.delete_account, or the dashboard) removes all of that user's data.
-- Row-level security scopes every table to its owner.

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

create type recurring_type as enum ('income', 'expense');

/* ------------------------------------------------------------------ */
/* Profiles: one row per user, created by the signup trigger below.   */
/* Small per-user settings are jsonb, read and written as a whole.    */
/* ------------------------------------------------------------------ */

create table profiles (
  id                    uuid primary key references auth.users on delete cascade,
  created_at            timestamptz not null default now(),
  -- one of AVATAR_PRESETS in @bankingbook/core, picked at random on signup
  avatar                text not null default (array[
                          'Astro', 'Bolt', 'Camera', 'Car', 'Chess', 'Coffee', 'Game', 'Rocket'
                        ])[floor(random() * 8 + 1)],
  -- savings goal % per year: { "2026": 35 }
  yearly_savings_goals  jsonb not null default '{}'::jsonb,
  -- [{ id, match, name, category }]: import-time merchant cleanup
  merchant_rules        jsonb not null default '[]'::jsonb,
  -- up to 4 dashboard tiles: [{ id, kind, color, icon, description?, amount?, category? }]
  quick_actions         jsonb not null default '[]'::jsonb,
  -- up to 4 Expense Lookup presets: [{ id, name, items: [{ key, label }] }]
  lookup_presets        jsonb not null default '[]'::jsonb,
  notification_settings jsonb not null default '{"billReminders": true, "tripReminders": true}'::jsonb
);

/* ------------------------------------------------------------------ */
/* Categories: system rows (user_id null, see seed.sql) + user rows.   */
/* ------------------------------------------------------------------ */

create table categories (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  name    text not null,
  color   text not null
);

/* ------------------------------------------------------------------ */
/* One-time expenses                                                  */
/* ------------------------------------------------------------------ */

create table expenses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  date        date not null,
  category_id uuid not null references categories,
  description text not null,
  amount      numeric(12,2) not null check (amount >= 0),
  created_at  timestamptz not null default now()
);

create index expenses_user_id_date_idx on expenses (user_id, date);
create index expenses_user_id_category_id_idx on expenses (user_id, category_id);

/* ------------------------------------------------------------------ */
/* Recurring income / expenses                                        */
/* ------------------------------------------------------------------ */
-- A template is a series' anchor: its kind and date range. Everything that can
-- change over time lives on revisions; a month uses the latest revision at or
-- before it, so edits apply "from this month on" and past months keep theirs.

create table recurring_templates (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  type       recurring_type not null,
  start_date date not null,
  end_date   date
);

create table recurring_revisions (
  id              uuid primary key default gen_random_uuid(),
  template_id     uuid not null references recurring_templates on delete cascade,
  effective_month date not null,
  is_active       boolean not null default true, -- false = stopped from this month
  label           text not null,
  category_id     uuid references categories,
  amount          numeric(12,2) not null check (amount >= 0),
  day_of_month    int not null check (day_of_month between 1 and 31),
  created_at      timestamptz not null default now(),
  unique (template_id, effective_month),
  constraint recurring_revisions_month_is_first
    check (date_trunc('month', effective_month) = effective_month)
);

/* ------------------------------------------------------------------ */
/* Payment plans: a trip or purchase paid off over time               */
/* ------------------------------------------------------------------ */

create table payment_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  name        text not null,
  category_id uuid references categories,
  start_date  date, -- trip window, optional
  end_date    date,
  auto_plan   boolean not null default false, -- Auto-Plan schedules the payoffs
  created_at  timestamptz not null default now()
);

create table payment_plan_items (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references payment_plans on delete cascade,
  label       text not null,
  amount      numeric(12,2) not null check (amount >= 0),
  category_id uuid references categories
);

create table payment_plan_payments (
  id      uuid primary key default gen_random_uuid(),
  plan_id uuid not null references payment_plans on delete cascade,
  date    date not null,
  amount  numeric(12,2) not null check (amount >= 0)
);

-- Expenses dated inside a trip window that the user excluded from (or added
-- to) the plan. expense_ref is an expense id or a recurring "series:month" key.
create table payment_plan_expense_overrides (
  plan_id     uuid not null references payment_plans on delete cascade,
  expense_ref text not null,
  primary key (plan_id, expense_ref)
);

/* ------------------------------------------------------------------ */
/* Per-month settings                                                 */
/* ------------------------------------------------------------------ */

create table month_settings (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null references auth.users on delete cascade,
  month                    date not null, -- YYYY-MM-01
  savings_percent_override numeric(5,2), -- null = the year's goal
  unique (user_id, month)
);

/* ------------------------------------------------------------------ */
/* Notifications inbox                                                */
/* ------------------------------------------------------------------ */

create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  title      text not null,
  body       text not null,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index notifications_user_id_created_at_idx on notifications (user_id, created_at desc);

/* ------------------------------------------------------------------ */
/* Row-level security                                                 */
/* ------------------------------------------------------------------ */

alter table profiles                       enable row level security;
alter table categories                     enable row level security;
alter table expenses                       enable row level security;
alter table recurring_templates            enable row level security;
alter table recurring_revisions            enable row level security;
alter table payment_plans                  enable row level security;
alter table payment_plan_items             enable row level security;
alter table payment_plan_payments          enable row level security;
alter table payment_plan_expense_overrides enable row level security;
alter table month_settings                 enable row level security;
alter table notifications                  enable row level security;

create policy profiles_self on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- Everyone reads the system categories; users manage only their own.
create policy categories_read on categories
  for select using (user_id is null or auth.uid() = user_id);
create policy categories_insert on categories
  for insert with check (auth.uid() = user_id);
create policy categories_update on categories
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy categories_delete on categories
  for delete using (auth.uid() = user_id);

create policy expenses_owner on expenses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy recurring_templates_owner on recurring_templates
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy payment_plans_owner on payment_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy month_settings_owner on month_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy notifications_owner on notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Child rows follow their parent's owner.
create policy recurring_revisions_owner on recurring_revisions
  for all
  using (exists (select 1 from recurring_templates t
                 where t.id = recurring_revisions.template_id and t.user_id = auth.uid()))
  with check (exists (select 1 from recurring_templates t
                      where t.id = recurring_revisions.template_id and t.user_id = auth.uid()));
create policy plan_items_owner on payment_plan_items
  for all
  using (exists (select 1 from payment_plans p
                 where p.id = payment_plan_items.plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from payment_plans p
                      where p.id = payment_plan_items.plan_id and p.user_id = auth.uid()));
create policy plan_payments_owner on payment_plan_payments
  for all
  using (exists (select 1 from payment_plans p
                 where p.id = payment_plan_payments.plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from payment_plans p
                      where p.id = payment_plan_payments.plan_id and p.user_id = auth.uid()));
create policy plan_overrides_owner on payment_plan_expense_overrides
  for all
  using (exists (select 1 from payment_plans p
                 where p.id = payment_plan_expense_overrides.plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from payment_plans p
                      where p.id = payment_plan_expense_overrides.plan_id and p.user_id = auth.uid()));

/* ------------------------------------------------------------------ */
/* Signup: create the profile and a welcome notification.             */
/* SECURITY DEFINER so it can write past RLS on the new user's behalf. */
/* ------------------------------------------------------------------ */

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.notifications (user_id, title, body)
  values (
    new.id,
    'Welcome to BankingBook 📘',
    'Welcome to your brand new budgeting app! Add your income and expenses to start telling every dollar where to go.'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

/* ------------------------------------------------------------------ */
/* Self-service account deletion (App Store guideline 5.1.1(v)).      */
/* Deletes only the caller; the cascade removes all of their data.    */
/* ------------------------------------------------------------------ */

create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Not authenticated';
  end if;
  delete from auth.users where id = caller;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
