# End-to-end tests

Everything here, and the phone app's tests in `apps/mobile/src/__tests__`, runs
against a **local** Supabase built from `supabase/migrations`, with made-up
accounts. Both refuse to run against any other address, so they can't touch
live data.

```bash
# 1. The local backend (needs Docker).
npx supabase init            # once; keep the generated config out of git
npx supabase start -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor

# 2. The website, built to use it.
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH
pnpm --filter @bankingbook/web build

# 3. The tests. They seed and check accounts with the local secret key.
export E2E_SECRET_KEY="$(npx supabase status -o env | sed -n 's/^SECRET_KEY="\(.*\)"/\1/p')"
pnpm --filter @bankingbook/web e2e
pnpm --filter @bankingbook/mobile test
```

Raise `auth.rate_limit.sign_in_sign_ups` in the generated config if sign-ins
start to fail: every test makes its own account.

Most tests pin the browser's clock (`open(path, { now })`), so they pass on any
day. `year-rollover.spec.ts` covers New Year's Eve, New Year's Day and the
evening hours when UTC is already tomorrow.

Not covered: real Google and Apple sign-in, the invite email, and anything iOS
or Android draws itself (swipes, tab bars, pickers).
