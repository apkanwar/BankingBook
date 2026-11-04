-- Expense Lookup presets: up to 4 saved sets of ticked expense descriptions per
-- user, stored on the profile so web and mobile share them (same shape and
-- reasoning as quick_actions — small, per-user, read and written as a whole).
--
-- Each entry is
--   { id, name, items: [{ key, label }] }
-- where `key` is the normalized description (descriptionKey in
-- @bankingbook/core) and `label` its display spelling. The 4-preset cap and
-- unique names are enforced by @bankingbook/core's savePreset.
--
-- RLS already scopes profiles to the owner, so no extra policy is needed.

alter table profiles
  add column if not exists lookup_presets jsonb not null default '[]'::jsonb;
