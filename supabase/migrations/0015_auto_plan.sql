-- Auto-Plan Mode: per-plan toggle. Turning it ON schedules the plan's
-- remaining balance as real payoff rows dated the LAST DAY of each month
-- through December (sized to each month's spare capacity, so tight months
-- take less); turning it OFF removes the plan's future-dated payoffs.
-- Payments already made are never touched. The rows are ordinary payoffs, so
-- Smart Budget Targets, the savings catch-up, and month capacity all see
-- them through the existing paths.
alter table payment_plans
  add column if not exists auto_plan boolean not null default false;
