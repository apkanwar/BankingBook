-- BankingBook: rename the welcome notification (app renamed from BudgetBee).
-- Recreate the signup trigger function with the new product name + 📒 branding,
-- and update any existing welcome rows in the live DB.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.notifications (user_id, title, body)
  values (
    new.id,
    'Welcome to BankingBook 📒',
    'Welcome to your brand new budgeting app! Add your income and expenses to start telling every dollar where to go.'
  );
  return new;
end;
$$;

update public.notifications
   set title = 'Welcome to BankingBook 📒'
 where title in ('Welcome to BudgetBee 🐝', 'Welcome to BankingBook 🐝');
