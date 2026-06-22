-- BudgetBee: user-defined merchant rules for import categorization.
--
-- Stored as JSON on the profile (small, per-user, read/written as a whole).
-- Each rule: { id, match, name, category } — if `match` (case-insensitive)
-- appears in an imported transaction's raw description, the import uses the
-- rule's name + category instead of the heuristic guess. RLS already scopes
-- profiles to the owner, so no extra policy is needed.

alter table profiles
  add column if not exists merchant_rules jsonb not null default '[]'::jsonb;
