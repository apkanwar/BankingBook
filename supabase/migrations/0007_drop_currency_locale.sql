/* ------------------------------------------------------------------ */
/* Remove the unused per-user currency / locale settings.             */
/* All formatting is fixed to CAD / en-CA in the apps.                */
/* ------------------------------------------------------------------ */
alter table profiles drop column if exists default_currency;
alter table profiles drop column if exists locale;
