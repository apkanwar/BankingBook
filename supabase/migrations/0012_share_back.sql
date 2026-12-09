-- Share back: someone viewing a book shared with them can share their own
-- book with its owner without knowing the owner's email.

-- my_books() gains `shared_back`: I already share my book with that owner
-- (any answer: a declined share still blocks a new invite to them).
drop function public.my_books();
create function public.my_books()
returns table (owner_id uuid, name text, avatar text, tabs text[], shared_back boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.owner_id, public.book_user_name(s.owner_id), p.avatar, s.tabs,
         exists (
           select 1
           from public.book_shares mine
           join auth.users u on u.id = s.owner_id
           where mine.owner_id = (select auth.uid())
             and (mine.invitee_id = s.owner_id or mine.invitee_email = lower(u.email))
         )
  from public.book_shares s
  left join public.profiles p on p.id = s.owner_id
  where s.invitee_id = (select auth.uid()) and s.status = 'accepted'
  order by s.responded_at;
$$;

revoke all on function public.my_books() from public, anon;
grant execute on function public.my_books() to authenticated;

-- Invite the owner of a book I've accepted to view mine. Their email stays on
-- the server. Returns the new share's id (the app emails the invite with it).
create function public.share_back(p_owner uuid, p_tabs text[], p_plan_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  their_email text;
  new_id uuid;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  if not exists (
    select 1 from public.book_shares s
    where s.owner_id = p_owner and s.invitee_id = me and s.status = 'accepted'
  ) then
    raise exception 'You can only share back with someone whose book you view';
  end if;
  select lower(u.email) into their_email from auth.users u where u.id = p_owner;
  if their_email is null then
    raise exception 'They no longer have an account';
  end if;
  -- Only my own plans can be picked.
  if p_plan_ids is not null and exists (
    select 1 from unnest(p_plan_ids) as x(id)
    where not exists (
      select 1 from public.payment_plans pp where pp.id = x.id and pp.user_id = me
    )
  ) then
    raise exception 'Unknown plan';
  end if;
  insert into public.book_shares (owner_id, invitee_email, tabs, plan_ids)
  values (
    me,
    their_email,
    p_tabs,
    case when 'plans' = any (p_tabs) then p_plan_ids else null end
  )
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.share_back(uuid, text[], uuid[]) from public, anon;
grant execute on function public.share_back(uuid, text[], uuid[]) to authenticated;
