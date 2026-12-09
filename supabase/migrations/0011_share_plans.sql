-- Shared books, round two:
--   * only Payment Plans (all, or chosen ones) and Investments can be shared
--   * one invite notification: the Accept/Decline card the apps draw from
--     my_invites(), no stored "Shared banking book" row as well
--   * people can pick the name others see (profiles.display_name)

/* ------------------------------------------------------------------ */
/* Display names                                                      */
/* ------------------------------------------------------------------ */

alter table public.profiles
  add column display_name text
  check (display_name is null or char_length(btrim(display_name)) between 1 and 50);

create or replace function public.book_user_name(uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    nullif(btrim(p.display_name), ''),
    nullif(u.raw_user_meta_data ->> 'full_name', ''),
    nullif(u.raw_user_meta_data ->> 'name', ''),
    split_part(u.email, '@', 1),
    'Member'
  )
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = uid;
$$;

/* ------------------------------------------------------------------ */
/* What can be shared: plans (all or some) and investments            */
/* ------------------------------------------------------------------ */

-- null: every plan, including ones made later
alter table public.book_shares add column plan_ids uuid[];

update public.book_shares
   set tabs = array(
     select t from unnest(tabs) t where t in ('plans', 'investments') order by t desc
   );
delete from public.book_shares where cardinality(tabs) = 0;

alter table public.book_shares drop constraint book_shares_tabs_check;
alter table public.book_shares add constraint book_shares_tabs_check check (
  cardinality(tabs) > 0 and tabs <@ array['plans', 'investments']
);
alter table public.book_shares add constraint book_shares_plan_ids_check check (
  plan_ids is null or cardinality(plan_ids) > 0
);

revoke insert, update on public.book_shares from anon, authenticated;
grant insert (id, owner_id, invitee_email, tabs, plan_ids) on public.book_shares to authenticated;
grant update (tabs, plan_ids) on public.book_shares to authenticated;

-- True when the caller has an accepted share of `owner`'s book that includes
-- this plan.
create function public.can_view_plan(owner uuid, plan uuid)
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
      and 'plans' = any (s.tabs)
      and (s.plan_ids is null or plan = any (s.plan_ids))
  );
$$;

-- True when `day` falls inside a trip plan of `owner`'s that the caller can
-- see: trip plans pull in the spending logged between their dates.
create function public.can_view_trip_expense(owner uuid, day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.book_shares s
    join public.payment_plans p on p.user_id = s.owner_id
    where s.owner_id = owner
      and s.invitee_id = (select auth.uid())
      and s.status = 'accepted'
      and 'plans' = any (s.tabs)
      and (s.plan_ids is null or p.id = any (s.plan_ids))
      and p.start_date is not null
      and p.end_date is not null
      and day between p.start_date and p.end_date
  );
$$;

revoke all on function public.can_view_plan(uuid, uuid) from public, anon;
revoke all on function public.can_view_trip_expense(uuid, date) from public, anon;
grant execute on function public.can_view_plan(uuid, uuid) to authenticated;
grant execute on function public.can_view_trip_expense(uuid, date) to authenticated;

-- Income and expenses aren't shareable any more.
drop policy recurring_templates_guest on public.recurring_templates;
drop policy recurring_revisions_guest on public.recurring_revisions;
drop policy month_settings_guest on public.month_settings;

drop policy expenses_guest on public.expenses;
create policy expenses_guest on public.expenses
  for select using (public.can_view_trip_expense(user_id, date));

drop policy payment_plans_guest on public.payment_plans;
create policy payment_plans_guest on public.payment_plans
  for select using (public.can_view_plan(user_id, id));

drop policy plan_items_guest on public.payment_plan_items;
create policy plan_items_guest on public.payment_plan_items
  for select using (exists (
    select 1 from public.payment_plans p
    where p.id = payment_plan_items.plan_id and public.can_view_plan(p.user_id, p.id)
  ));

drop policy plan_payments_guest on public.payment_plan_payments;
create policy plan_payments_guest on public.payment_plan_payments
  for select using (exists (
    select 1 from public.payment_plans p
    where p.id = payment_plan_payments.plan_id and public.can_view_plan(p.user_id, p.id)
  ));

drop policy plan_overrides_guest on public.payment_plan_expense_overrides;
create policy plan_overrides_guest on public.payment_plan_expense_overrides
  for select using (exists (
    select 1 from public.payment_plans p
    where p.id = payment_plan_expense_overrides.plan_id and public.can_view_plan(p.user_id, p.id)
  ));

-- Members now carry their plan selection.
drop function public.book_members();
create function public.book_members()
returns table (
  id uuid, invitee_email text, status text, tabs text[], plan_ids uuid[],
  created_at timestamptz, name text, avatar text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.invitee_email, s.status, s.tabs, s.plan_ids, s.created_at,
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

revoke all on function public.book_members() from public, anon;
grant execute on function public.book_members() to authenticated;

/* ------------------------------------------------------------------ */
/* One invite notification                                            */
/* ------------------------------------------------------------------ */

create or replace function public.handle_book_share_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from auth.users u
    where u.id = new.owner_id and lower(u.email) = new.invitee_email
  ) then
    raise exception 'You can''t invite yourself';
  end if;
  return new;
end;
$$;

revoke all on function public.handle_book_share_insert() from public, anon, authenticated;

create or replace function public.handle_new_user()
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

drop function public.book_invite_notification(public.book_shares, uuid);

delete from public.notifications where title = '📘 Shared banking book';
