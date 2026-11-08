-- Lock down SECURITY DEFINER helpers that PostgREST exposes as RPCs.
--
-- Supabase grants EXECUTE on every new function in `public` to anon and
-- authenticated, so SECURITY DEFINER functions become callable at
-- /rest/v1/rpc/<name> (security advisor lints 0028 / 0029). Trigger and
-- event-trigger functions don't need EXECUTE to fire, so revoking it
-- only closes the RPC path.

-- Signup trigger (on_auth_user_created on auth.users). Runs only as a trigger.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Event-trigger function behind `ensure_rls`, which enables RLS on new public
-- tables. It was created in the dashboard and isn't in these migrations, so
-- skip it when it doesn't exist (e.g. a database built from migrations alone).
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;

-- Self-service account deletion stays callable by `authenticated` on purpose:
-- it deletes only auth.uid(). Make sure anon (and PUBLIC) can't call it.
revoke execute on function public.delete_account() from public, anon;
