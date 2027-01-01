# 📘 BankingBook

Zero-based budgeting for Canadians — web, iOS, and Android from one shared brain.

> **Budget identity:** `Remaining = Income − Savings − Expenses`
> A savings **percentage** target is the same as an **expense cap**:
> `Expense budget = Income × (1 − savings%)`. Underspend sweeps into savings at
> month-end, so you always meet (or beat) your target.

## Monorepo layout

```
apps/
  web/      Next.js 16 (App Router, Tailwind v4) — web app
  mobile/   Expo 57 (Expo Router, React Native 0.86, NativeWind) — iOS + Android
            plugins/ holds the Siri App Intents and the iOS scene setup
packages/
  core/     the shared brain: all budget math (month summaries, Auto-Plan,
            savings catch-up, trends, expense lookup + presets, imports)
  ui/       the shared colour palette (Tailwind theme for both apps) and
            CAD / percent formatting
supabase/
  migrations/0001_schema.sql   the full schema + row-level security
  seed.sql                     system default categories
```

Both apps import `@bankingbook/core` and `@bankingbook/ui`, so the money math
and the colours exist in exactly one place and can't drift between platforms.

## Commands

```bash
pnpm install                            # install everything
pnpm web                                # run the Next.js web app
pnpm mobile                             # run the Expo app (then i / a)
pnpm --filter @bankingbook/core test    # budget-math tests
pnpm --filter @bankingbook/web e2e      # the website in a browser (see apps/web/e2e/README.md)
pnpm --filter @bankingbook/mobile test  # the phone app's screens (same setup)
pnpm typecheck                          # typecheck all packages
pnpm lint                               # lint all packages
```

## Releasing to Google Play

From `apps/mobile`:

```bash
eas workflow:run play-store.yml   # build the .aab, upload to internal testing
```

Then promote the release in the Play Console. The upload uses the Google service
account key stored on expo.dev (project → Credentials → Android); never commit it.
The website's APK is separate, built by `.github/workflows/android-release.yml`.

## Stack

- **Next.js (web) + Expo React Native (mobile)** sharing `packages/*`.
- **Supabase** for Postgres + Auth. Row-level security scopes every table to
  its owner; deleting an auth user cascades to all of their data.
- **Siri** (iOS): App Intents in `apps/mobile/plugins/AddExpenseIntent.swift`
  answer from numbers the app mirrors into `UserDefaults`, so they don't need
  to start React Native.
