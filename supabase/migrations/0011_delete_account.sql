-- Self-service account deletion (Apple App Store guideline 5.1.1(v)).
--
-- The mobile client only holds the publishable/anon key and cannot call the
-- admin API, so deletion goes through this RPC instead. Deleting the caller's
-- auth.users row cascades to every table that references it `on delete cascade`
-- — profiles, categories, expenses, payment_plans (+ items / payments /
-- overrides), recurring_templates (+ revisions), month_settings and
-- notifications — i.e. all of the user's data. One delete removes everything.
--
-- SECURITY DEFINER so it runs with the owner's privileges (needed to touch the
-- auth schema). It only ever deletes the *calling* user (auth.uid()), never
-- anyone else's row, so a signed-in user can delete themselves and no one else.
create or replace function public.delete_account()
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

-- Only signed-in users may call it (never anon), and always for themselves.
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
