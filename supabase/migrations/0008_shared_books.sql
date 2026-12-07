-- Shared banking books: an owner invites people by email to VIEW their book,
-- choosing which tabs each person can see. Guests never write: every policy
-- added here is FOR SELECT, alongside the existing owner-only FOR ALL ones.
--
-- Tabs and the data they open up:
--   income       income series (recurring_templates type 'income') and the
--                month savings % overrides
--   expenses     expenses and expense series
--   plans        payment plans and their items, payments and overrides
--   investments  investment accounts, transactions and recurring contributions
--   dashboard,   pages only: they show whatever the other shared tabs open up
--   yearly

/* ------------------------------------------------------------------ */
/* book_shares                                                        */
/* ------------------------------------------------------------------ */

create table public.book_shares (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users on delete cascade,
  -- invites go to an email, so they can wait for someone who hasn't signed up
  invitee_email text not null check (invitee_email = lower(btrim(invitee_email)) and invitee_email like '%_@_%'),
  -- set when the invitee answers
  invitee_id    uuid references auth.users on delete cascade,
  tabs          text[] not null check (
                  cardinality(tabs) > 0
                  and tabs <@ array['dashboard','income','expenses','plans','investments','yearly']
                ),
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  unique (owner_id, invitee_email)
);

create index book_shares_invitee_id_idx on public.book_shares (invitee_id);
create index book_shares_invitee_email_idx on public.book_shares (invitee_email);

alter table public.book_shares enable row level security;

create policy book_shares_owner on public.book_shares
  for all
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy book_shares_invitee_read on public.book_shares
  for select
  using (
    (select auth.uid()) = invitee_id
    or invitee_email = lower((select auth.jwt()) ->> 'email')
  );

-- Leaving a shared book deletes the share.
create policy book_shares_invitee_leave on public.book_shares
  for delete
  using (
    (select auth.uid()) = invitee_id
    or invitee_email = lower((select auth.jwt()) ->> 'email')
  );

-- Owners pick the email and the tabs; only respond_to_invite() can answer.
revoke insert, update on public.book_shares from anon, authenticated;
grant insert (id, owner_id, invitee_email, tabs) on public.book_shares to authenticated;
grant update (tabs) on public.book_shares to authenticated;

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

-- A user's display name, as the apps show it: Google's full name, else the
-- email's local part. Internal: not callable by clients.
create function public.book_user_name(uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''),
    split_part(u.email, '@', 1),
    'Member'
  )
  from auth.users u
  where u.id = uid;
$$;

revoke all on function public.book_user_name(uuid) from public, anon, authenticated;

-- True when the caller has accepted a share of `owner`'s book that includes
-- `tab`. SECURITY DEFINER so policies on other tables can read book_shares.
create function public.can_view(owner uuid, tab text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.book_shares s
    where s.owner_id = owner
      and s.invitee_id = (select auth.uid())
      and s.status = 'accepted'
      and tab = any (s.tabs)
  );
$$;

-- True when the caller can see any part of `owner`'s book.
create function public.can_view_any(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.book_shares s
    where s.owner_id = owner
      and s.invitee_id = (select auth.uid())
      and s.status = 'accepted'
  );
$$;

revoke all on function public.can_view(uuid, text) from public, anon;
revoke all on function public.can_view_any(uuid) from public, anon;
grant execute on function public.can_view(uuid, text) to authenticated;
grant execute on function public.can_view_any(uuid) to authenticated;

/* ------------------------------------------------------------------ */
/* Read access for guests                                             */
/* ------------------------------------------------------------------ */

create policy recurring_templates_guest on public.recurring_templates
  for select
  using (public.can_view(user_id, case type when 'income' then 'income' else 'expenses' end));

create policy recurring_revisions_guest on public.recurring_revisions
  for select
  using (exists (
    select 1 from public.recurring_templates t
    where t.id = recurring_revisions.template_id
      and public.can_view(t.user_id, case t.type when 'income' then 'income' else 'expenses' end)
  ));

create policy expenses_guest on public.expenses
  for select using (public.can_view(user_id, 'expenses'));

create policy month_settings_guest on public.month_settings
  for select using (public.can_view(user_id, 'income'));

create policy categories_guest on public.categories
  for select using (user_id is not null and public.can_view_any(user_id));

create policy payment_plans_guest on public.payment_plans
  for select using (public.can_view(user_id, 'plans'));

create policy plan_items_guest on public.payment_plan_items
  for select using (exists (
    select 1 from public.payment_plans p
    where p.id = payment_plan_items.plan_id and public.can_view(p.user_id, 'plans')
  ));

create policy plan_payments_guest on public.payment_plan_payments
  for select using (exists (
    select 1 from public.payment_plans p
    where p.id = payment_plan_payments.plan_id and public.can_view(p.user_id, 'plans')
  ));

create policy plan_overrides_guest on public.payment_plan_expense_overrides
  for select using (exists (
    select 1 from public.payment_plans p
    where p.id = payment_plan_expense_overrides.plan_id and public.can_view(p.user_id, 'plans')
  ));

create policy investment_accounts_guest on public.investment_accounts
  for select using (public.can_view(user_id, 'investments'));

create policy investment_transactions_guest on public.investment_transactions
  for select using (public.can_view(user_id, 'investments'));

create policy investment_recurring_guest on public.investment_recurring
  for select using (public.can_view(user_id, 'investments'));

/* ------------------------------------------------------------------ */
/* RPCs                                                               */
/* ------------------------------------------------------------------ */

-- Books shared with me that I accepted.
create function public.my_books()
returns table (owner_id uuid, name text, avatar text, tabs text[])
language sql
stable
security definer
set search_path = ''
as $$
  select s.owner_id, public.book_user_name(s.owner_id), p.avatar, s.tabs
  from public.book_shares s
  left join public.profiles p on p.id = s.owner_id
  where s.invitee_id = (select auth.uid()) and s.status = 'accepted'
  order by s.responded_at;
$$;

-- Invites waiting for my answer.
create function public.my_invites()
returns table (id uuid, owner_id uuid, name text, avatar text, tabs text[], created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.owner_id, public.book_user_name(s.owner_id), p.avatar, s.tabs, s.created_at
  from public.book_shares s
  left join public.profiles p on p.id = s.owner_id
  where s.status = 'pending'
    and (s.invitee_id = (select auth.uid())
         or s.invitee_email = (select lower(u.email) from auth.users u where u.id = (select auth.uid())))
  order by s.created_at desc;
$$;

-- Everyone I've invited, with their name and picture once they have an account.
create function public.book_members()
returns table (
  id uuid, invitee_email text, status text, tabs text[], created_at timestamptz,
  name text, avatar text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.invitee_email, s.status, s.tabs, s.created_at,
         public.book_user_name(u.id), p.avatar
  from public.book_shares s
  left join auth.users u on u.id = coalesce(
    s.invitee_id,
    (select u2.id from auth.users u2 where lower(u2.email) = s.invitee_email limit 1)
  )
  left join public.profiles p on p.id = u.id
  where s.owner_id = (select auth.uid())
  order by s.created_at;
$$;

-- Accept or decline an invite sent to me.
create function public.respond_to_invite(share_id uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  caller_email text;
  share public.book_shares;
begin
  if caller is null then
    raise exception 'Not authenticated';
  end if;
  select lower(email) into caller_email from auth.users where id = caller;

  update public.book_shares s
     set status = case when accept then 'accepted' else 'declined' end,
         invitee_id = caller,
         responded_at = now()
   where s.id = share_id
     and s.status = 'pending'
     and (s.invitee_id = caller or s.invitee_email = caller_email)
  returning * into share;

  if share.id is null then
    raise exception 'Invite not found';
  end if;

  if accept then
    insert into public.notifications (user_id, title, body)
    values (
      share.owner_id,
      'Invite accepted',
      public.book_user_name(caller) || ' can now view your banking book.'
    );
  end if;
end;
$$;

-- The parts of an owner's profile their book needs to compute (savings goals,
-- investment settings and birthday for TFSA room), for guests only.
create function public.shared_book_profile(owner uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'avatar', p.avatar,
    'yearly_savings_goals', p.yearly_savings_goals,
    'investment_settings', p.investment_settings,
    'birthday', p.birthday
  )
  from public.profiles p
  where p.id = owner and public.can_view_any(owner);
$$;

revoke all on function public.my_books() from public, anon;
revoke all on function public.my_invites() from public, anon;
revoke all on function public.book_members() from public, anon;
revoke all on function public.respond_to_invite(uuid, boolean) from public, anon;
revoke all on function public.shared_book_profile(uuid) from public, anon;
grant execute on function public.my_books() to authenticated;
grant execute on function public.my_invites() to authenticated;
grant execute on function public.book_members() to authenticated;
grant execute on function public.respond_to_invite(uuid, boolean) to authenticated;
grant execute on function public.shared_book_profile(uuid) to authenticated;

/* ------------------------------------------------------------------ */
/* Invite notifications                                               */
/* ------------------------------------------------------------------ */

create function public.book_invite_notification(share public.book_shares, invitee uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, title, body)
  values (
    invitee,
    '📘 Shared banking book',
    public.book_user_name(share.owner_id)
      || ' invited you to view their banking book. Accept it in your notifications.'
  );
$$;

revoke all on function public.book_invite_notification(public.book_shares, uuid)
  from public, anon, authenticated;

-- New invites: no self-invites; tell the invitee if they already have an account.
create function public.handle_book_share_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitee uuid;
begin
  select u.id into invitee from auth.users u where lower(u.email) = new.invitee_email limit 1;
  if invitee = new.owner_id then
    raise exception 'You can''t invite yourself';
  end if;
  if invitee is not null then
    perform public.book_invite_notification(new, invitee);
  end if;
  return new;
end;
$$;

create trigger on_book_share_created
  after insert on public.book_shares
  for each row execute function public.handle_book_share_insert();

-- Signup also tells new users about invites that were waiting for them.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  share public.book_shares;
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.notifications (user_id, title, body)
  values (
    new.id,
    'Welcome to BankingBook 📘',
    'Welcome to your brand new budgeting app! Add your income and expenses to start telling every dollar where to go.'
  );
  for share in
    select * from public.book_shares
    where invitee_email = lower(new.email) and status = 'pending'
  loop
    perform public.book_invite_notification(share, new.id);
  end loop;
  return new;
end;
$$;
