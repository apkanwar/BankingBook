-- Dashboard quick actions: up to 7 one-tap tiles per user, stored on the profile
-- so web and mobile share one set (same shape as merchant_rules / notification_settings
-- — small, per-user, read and written as a whole).
--
-- Each entry is
--   { id, kind: 'expense' | 'plan_payoff', color, icon, description?, amount?, category? }
-- where `icon` is either a curated key from @bankingbook/core's QUICK_ACTION_ICONS
-- or a literal emoji character.
--
-- RLS already scopes profiles to the owner, so no extra policy is needed.

alter table profiles
  add column if not exists quick_actions jsonb not null default '[]'::jsonb;
