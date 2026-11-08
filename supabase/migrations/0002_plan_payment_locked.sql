-- Paid early on an Auto-Plan trip: Auto-Plan counts the payment as paid and
-- never reschedules it, whatever its date.
alter table payment_plan_payments
  add column locked boolean not null default false;
