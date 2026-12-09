-- Expenses can be shared too, alongside Payment Plans and Investments.

alter table public.book_shares drop constraint book_shares_tabs_check;
alter table public.book_shares add constraint book_shares_tabs_check check (
  cardinality(tabs) > 0 and tabs <@ array['plans', 'expenses', 'investments']
);

-- Every expense when Expenses is shared; otherwise only the trip expenses of
-- shared plans (a plan's page lists them).
drop policy expenses_guest on public.expenses;
create policy expenses_guest on public.expenses
  for select using (
    public.can_view(user_id, 'expenses') or public.can_view_trip_expense(user_id, date)
  );

-- Recurring expenses show on the Expenses page too. Recurring income stays
-- private.
create policy recurring_templates_guest on public.recurring_templates
  for select using (type = 'expense' and public.can_view(user_id, 'expenses'));

create policy recurring_revisions_guest on public.recurring_revisions
  for select using (exists (
    select 1 from public.recurring_templates t
    where t.id = recurring_revisions.template_id
      and t.type = 'expense'
      and public.can_view(t.user_id, 'expenses')
  ));
