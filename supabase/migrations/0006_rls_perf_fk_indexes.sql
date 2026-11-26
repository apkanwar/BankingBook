-- Supabase advisor fixes (performance). No change to who can see what.
--
-- 1. auth_rls_initplan: wrap auth.uid() in a scalar subquery so Postgres
--    evaluates it once per statement instead of once per row. ALTER POLICY
--    swaps the expressions in place: same roles, commands and logic, and no
--    moment where a table is left without its policy.
-- 2. unindexed_foreign_keys: cover every foreign key with an index. The
--    user_id ones also back the RLS filters above.

-- ---------------------------------------------------------------- policies

alter policy profiles_self on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

alter policy categories_read on public.categories
  using (user_id is null or (select auth.uid()) = user_id);
alter policy categories_insert on public.categories
  with check ((select auth.uid()) = user_id);
alter policy categories_update on public.categories
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
alter policy categories_delete on public.categories
  using ((select auth.uid()) = user_id);

alter policy expenses_owner on public.expenses
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy month_settings_owner on public.month_settings
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy notifications_owner on public.notifications
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy recurring_templates_owner on public.recurring_templates
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy recurring_revisions_owner on public.recurring_revisions
  using (exists (select 1 from public.recurring_templates t
                 where t.id = recurring_revisions.template_id
                   and t.user_id = (select auth.uid())))
  with check (exists (select 1 from public.recurring_templates t
                      where t.id = recurring_revisions.template_id
                        and t.user_id = (select auth.uid())));

alter policy payment_plans_owner on public.payment_plans
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy plan_items_owner on public.payment_plan_items
  using (exists (select 1 from public.payment_plans p
                 where p.id = payment_plan_items.plan_id
                   and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.payment_plans p
                      where p.id = payment_plan_items.plan_id
                        and p.user_id = (select auth.uid())));

alter policy plan_payments_owner on public.payment_plan_payments
  using (exists (select 1 from public.payment_plans p
                 where p.id = payment_plan_payments.plan_id
                   and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.payment_plans p
                      where p.id = payment_plan_payments.plan_id
                        and p.user_id = (select auth.uid())));

alter policy plan_overrides_owner on public.payment_plan_expense_overrides
  using (exists (select 1 from public.payment_plans p
                 where p.id = payment_plan_expense_overrides.plan_id
                   and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.payment_plans p
                      where p.id = payment_plan_expense_overrides.plan_id
                        and p.user_id = (select auth.uid())));

alter policy investment_accounts_owner on public.investment_accounts
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy investment_transactions_owner on public.investment_transactions
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
              and exists (select 1 from public.investment_accounts a
                          where a.id = investment_transactions.account_id
                            and a.user_id = (select auth.uid())));

alter policy investment_recurring_owner on public.investment_recurring
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id
              and exists (select 1 from public.investment_accounts a
                          where a.id = investment_recurring.account_id
                            and a.user_id = (select auth.uid())));

-- ------------------------------------------------------ foreign-key indexes

create index if not exists categories_user_id_idx            on public.categories (user_id);
create index if not exists expenses_category_id_idx          on public.expenses (category_id);
create index if not exists investment_recurring_user_id_idx  on public.investment_recurring (user_id);
create index if not exists payment_plan_items_plan_id_idx    on public.payment_plan_items (plan_id);
create index if not exists payment_plan_items_category_id_idx on public.payment_plan_items (category_id);
create index if not exists payment_plan_payments_plan_id_idx on public.payment_plan_payments (plan_id);
create index if not exists payment_plans_user_id_idx         on public.payment_plans (user_id);
create index if not exists payment_plans_category_id_idx     on public.payment_plans (category_id);
create index if not exists recurring_revisions_category_id_idx on public.recurring_revisions (category_id);
create index if not exists recurring_templates_user_id_idx   on public.recurring_templates (user_id);

-- ------------------------------------------------- accepted advisor warning

comment on function public.delete_account() is
  'In-app account deletion (App Store 5.1.1(v), Google Play). SECURITY DEFINER '
  'and executable by authenticated on purpose: it deletes only auth.uid()''s '
  'own auth.users row, which cascades to all of that user''s data. anon has '
  'no EXECUTE.';
