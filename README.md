# 🐝 BudgetBee

Zero-Based Budgeting for Canadians — web, iOS, and Android from one shared brain.

> **Budget identity:** `Remaining = Income − Savings − Expenses`
> A savings **percentage** target is the same as an **expense cap**:
> `Expense budget = Income × (1 − savings%)`. Underspend sweeps into savings at
> month-end, so you always meet (or beat) your target.

## Monorepo layout

```
apps/
  web/      Next.js 16 (App Router, Tailwind) — web app
  mobile/   Expo (Expo Router, RN 0.85) — iOS + Android
packages/
  core/     the shared brain: zod types + all budget math (monthSummary,
            planTotals, categoryBreakdown) + default categories
  ui/       shared tokens (category palette) + CAD/percent/date formatting
supabase/
  migrations/0001_init.sql   schema + row-level security
  seed.sql                   system default categories
```

Both apps import `@bankingbook/core` and `@bankingbook/ui`, so the money math
exists in exactly one place and can never drift between platforms.

## Commands

```bash
pnpm install          # install everything
pnpm web              # run the Next.js web app
pnpm mobile           # run the Expo app (then i / a / w)
pnpm --filter @bankingbook/core test   # budget-math tests
pnpm typecheck        # typecheck all packages
pnpm build            # build everything
```

## Stack decisions

- **Next.js (web) + Expo React Native (mobile)** sharing `packages/*`.
- **Supabase** (pin to a Canadian region) for Postgres + Auth + Storage +
  Edge Functions. RLS isolates every user's data.
- **Screenshot → expenses** (planned): upload to Storage → Edge Function calls
  a Claude vision model → structured rows staged in `receipts` → user confirms
  into `expenses`. Runs server-side so the API key never ships in the app.

## Status

Scaffold complete and verified: core tests pass, web builds, mobile typechecks.
Not yet built: Supabase client/auth, real data screens, charts, the AI pipeline.
```
