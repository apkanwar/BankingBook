-- Title case for notification titles, and "Banking Book" in the invite-accepted body.

create or replace function public.respond_to_invite(share_id uuid, accept boolean)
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
      'Invite Accepted',
      public.book_user_name(caller) || ' can now view your Banking Book.'
    );
  end if;
end;
$$;

update public.notifications
  set title = 'Invite Accepted', body = replace(body, 'banking book', 'Banking Book')
  where title = 'Invite accepted';
update public.notifications set title = 'Upcoming Bill' where title = 'Upcoming bill';
update public.notifications set title = 'Trip Starting' where title = 'Trip starting';
