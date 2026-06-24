-- Switch the welcome notification's book emoji from the yellow 📒 to the blue 📘
-- so it matches the new BankingBook logo. Recreate the signup trigger function
-- (for new users) and update any existing welcome rows in the live DB.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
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

update public.notifications
   set title = 'Welcome to BankingBook 📘'
 where title = 'Welcome to BankingBook 📒';
