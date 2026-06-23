-- BudgetBee: per-user notifications.
--
-- One row per notification, owned by a user. Read state is a nullable
-- timestamp (read_at) rather than a boolean so we keep "when". This scales
-- to any number of users — RLS scopes every query to the owner and the
-- (user_id, created_at) index keeps the inbox query fast.

create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  title      text not null,
  body       text not null,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);

create index on notifications (user_id, created_at desc);

alter table notifications enable row level security;

create policy notifications_owner on notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

/* ------------------------------------------------------------------ */
/* Seed a welcome notification at signup (SECURITY DEFINER bypasses    */
/* RLS, so the trigger can insert on the new user's behalf).           */
/* ------------------------------------------------------------------ */
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.notifications (user_id, title, body)
  values (
    new.id,
    'Welcome to BankingBook 📒',
    'Welcome to your brand new budgeting app! Add your income and expenses to start telling every dollar where to go.'
  );
  return new;
end;
$$;

-- Backfill: give existing users who have no notifications the welcome row.
insert into public.notifications (user_id, title, body)
select p.id,
       'Welcome to BankingBook 📒',
       'Welcome to your brand new budgeting app! Add your income and expenses to start telling every dollar where to go.'
from public.profiles p
where not exists (
  select 1 from public.notifications n where n.user_id = p.id
);
