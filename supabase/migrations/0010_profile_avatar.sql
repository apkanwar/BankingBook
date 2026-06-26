-- Preset profile picture (one of 8) each user is randomly assigned at signup and
-- can change from the profile page. We stopped using the Google account photo.
-- The handle_new_user trigger inserts profiles (id) only, so new rows pick up the
-- random default below automatically.

alter table profiles add column if not exists avatar text;

-- Backfill existing users with a random preset (one per row).
update profiles
   set avatar = (array['Astro','Bolt','Camera','Car','Chess','Coffee','Game','Rocket'])[floor(random() * 8 + 1)]
 where avatar is null;

alter table profiles
  alter column avatar set default
    (array['Astro','Bolt','Camera','Car','Chess','Coffee','Game','Rocket'])[floor(random() * 8 + 1)];

alter table profiles alter column avatar set not null;
