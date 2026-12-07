-- When the invite email went out (send-invite-email Edge Function). Set only
-- by the function, with the service role: clients can't write this column.
alter table public.book_shares add column invite_emailed_at timestamptz;

create index book_shares_owner_emailed_idx
  on public.book_shares (owner_id, invite_emailed_at)
  where invite_emailed_at is not null;
