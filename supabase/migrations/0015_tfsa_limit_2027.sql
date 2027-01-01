-- 2027 TFSA dollar limit, announced by CRA on December 1, 2026. Without the
-- row, 2027 carried 2026's $7,000.
insert into contribution_limits (kind, year, amount) values ('tfsa', 2027, 7500)
on conflict (kind, year) do update set amount = excluded.amount;
