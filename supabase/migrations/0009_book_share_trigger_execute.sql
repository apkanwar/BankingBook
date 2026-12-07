-- Trigger-only: nobody calls it through the API.
revoke all on function public.handle_book_share_insert() from public, anon, authenticated;
