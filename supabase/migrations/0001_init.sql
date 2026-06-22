-- BudgetBee initial schema
-- Zero-based budgeting: Remaining = Income - Savings - Expenses
-- Tables are ordered so inline foreign keys resolve without forward refs.

/* ------------------------------------------------------------------ */
/* enums                                                              */
/* ------------------------------------------------------------------ */
create type category_kind  as enum ('expense','income','savings');
create type expense_type   as enum ('one_time','recurring','plan');
create type recurring_type as enum ('income','expense');
create type receipt_status as enum ('pending','parsed','confirmed','discarded');
create type plan_status    as enum ('active','paid','cancelled');

/* ------------------------------------------------------------------ */
/* profiles                                                           */
/* ------------------------------------------------------------------ */
create table profiles (
  id                      uuid primary key references auth.users on delete cascade,
  default_currency        text not null default 'CAD',
  locale                  text not null default 'en-CA',
  default_savings_percent numeric(5,2) not null default 50,
  auto_sweep_remaining    boolean not null default true,
  created_at              timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* categories (system defaults have user_id = null)                   */
/* ------------------------------------------------------------------ */
create table categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users on delete cascade,
  name        text not null,
  kind        category_kind not null default 'expense',
  color       text not null,
  icon        text,
  sort_order  int not null default 0,
  is_archived boolean not null default false
);

/* ------------------------------------------------------------------ */
/* savings goals                                                      */
/* ------------------------------------------------------------------ */
create table savings_goals (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users on delete cascade,
  name              text not null,
  target_amount     numeric(12,2),
  target_date       date,
  is_emergency_fund boolean not null default false,
  is_active         boolean not null default true
);

/* ------------------------------------------------------------------ */
/* payment plans (your Japan Trip table)                              */
/* ------------------------------------------------------------------ */
create table payment_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade,
  name        text not null,
  category_id uuid references categories,
  status      plan_status not null default 'active',
  notes       text,
  created_at  timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* recurring templates                                                */
/* ------------------------------------------------------------------ */
create table recurring_templates (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade,
  type         recurring_type not null,
  category_id  uuid references categories,
  label        text not null,
  amount       numeric(12,2) not null check (amount >= 0),
  day_of_month int check (day_of_month between 1 and 31),
  start_date   date not null,
  end_date     date,
  is_active    boolean not null default true
);

/* ------------------------------------------------------------------ */
/* receipts (AI screenshot pipeline)                                  */
/* ------------------------------------------------------------------ */
create table receipts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  image_path     text not null,
  status         receipt_status not null default 'pending',
  raw_extraction jsonb,
  created_at     timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* income                                                             */
/* ------------------------------------------------------------------ */
create table income (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users on delete cascade,
  date                  date not null,
  source                text not null,
  amount                numeric(12,2) not null check (amount >= 0),
  recurring_template_id uuid references recurring_templates on delete set null,
  notes                 text,
  created_at            timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* expenses                                                           */
/* ------------------------------------------------------------------ */
create table expenses (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users on delete cascade,
  date                  date not null,
  category_id           uuid not null references categories,
  description           text not null,
  amount                numeric(12,2) not null check (amount >= 0),
  type                  expense_type not null default 'one_time',
  payment_plan_id       uuid references payment_plans on delete set null,
  recurring_template_id uuid references recurring_templates on delete set null,
  origin                text not null default 'manual',
  receipt_id            uuid references receipts on delete set null,
  notes                 text,
  created_at            timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* savings                                                            */
/* ------------------------------------------------------------------ */
create table savings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  date       date not null,
  label      text not null,
  amount     numeric(12,2) not null check (amount >= 0),
  goal_id    uuid references savings_goals on delete set null,
  is_sweep   boolean not null default false,
  notes      text,
  created_at timestamptz not null default now()
);

/* ------------------------------------------------------------------ */
/* payment plan items + payments                                      */
/* ------------------------------------------------------------------ */
create table payment_plan_items (
  id      uuid primary key default gen_random_uuid(),
  plan_id uuid not null references payment_plans on delete cascade,
  label   text not null,
  amount  numeric(12,2) not null check (amount >= 0)
);

create table payment_plan_payments (
  id         uuid primary key default gen_random_uuid(),
  plan_id    uuid not null references payment_plans on delete cascade,
  date       date not null,
  amount     numeric(12,2) not null check (amount >= 0),
  expense_id uuid references expenses on delete set null
);

/* ------------------------------------------------------------------ */
/* per-month overrides + close state                                  */
/* ------------------------------------------------------------------ */
create table month_settings (
  id                       uuid primary key default gen_random_uuid(),
  user_id                  uuid not null references auth.users on delete cascade,
  month                    date not null,
  savings_percent_override numeric(5,2),
  is_closed                boolean not null default false,
  unique (user_id, month)
);

/* ------------------------------------------------------------------ */
/* indexes for the common month/category queries                      */
/* ------------------------------------------------------------------ */
create index on income   (user_id, date);
create index on expenses (user_id, date);
create index on expenses (user_id, category_id);
create index on savings  (user_id, date);

/* ------------------------------------------------------------------ */
/* row level security                                                 */
/* ------------------------------------------------------------------ */
alter table profiles            enable row level security;
alter table categories          enable row level security;
alter table savings_goals       enable row level security;
alter table payment_plans       enable row level security;
alter table recurring_templates enable row level security;
alter table receipts            enable row level security;
alter table income              enable row level security;
alter table expenses            enable row level security;
alter table savings             enable row level security;
alter table payment_plan_items  enable row level security;
alter table payment_plan_payments enable row level security;
alter table month_settings      enable row level security;

-- profile: owner-only, keyed on the row id (= auth user id)
create policy profiles_self on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- categories: everyone reads system defaults + their own; writes are owner-only
create policy categories_read on categories
  for select using (user_id is null or auth.uid() = user_id);
create policy categories_insert on categories
  for insert with check (auth.uid() = user_id);
create policy categories_update on categories
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy categories_delete on categories
  for delete using (auth.uid() = user_id);

-- straightforward owner-only tables
create policy savings_goals_owner on savings_goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy payment_plans_owner on payment_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy recurring_templates_owner on recurring_templates
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy receipts_owner on receipts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy income_owner on income
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy expenses_owner on expenses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy savings_owner on savings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy month_settings_owner on month_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- plan children: ownership flows through the parent plan
create policy plan_items_owner on payment_plan_items
  for all using (
    exists (select 1 from payment_plans p
            where p.id = plan_id and p.user_id = auth.uid())
  ) with check (
    exists (select 1 from payment_plans p
            where p.id = plan_id and p.user_id = auth.uid())
  );
create policy plan_payments_owner on payment_plan_payments
  for all using (
    exists (select 1 from payment_plans p
            where p.id = plan_id and p.user_id = auth.uid())
  ) with check (
    exists (select 1 from payment_plans p
            where p.id = plan_id and p.user_id = auth.uid())
  );

/* ------------------------------------------------------------------ */
/* auto-create a profile row when a new auth user signs up            */
/* ------------------------------------------------------------------ */
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
