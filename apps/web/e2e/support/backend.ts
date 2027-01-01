import { randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** The local Supabase from `supabase start`. */
export const API_URL = process.env.E2E_API_URL ?? "http://127.0.0.1:54321";
export const PUBLISHABLE_KEY =
  process.env.E2E_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const SECRET_KEY = process.env.E2E_SECRET_KEY;
if (!SECRET_KEY) throw new Error("Set E2E_SECRET_KEY to the local Supabase's secret key: see apps/web/e2e/README.md.");
export const PASSWORD = "local-test-only";

/** Bypasses row-level security: for seeding and checking what was saved. */
export const admin: SupabaseClient = createClient(API_URL, SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export interface TestUser {
  id: string;
  email: string;
  name: string;
}

/** Fail loudly: a seed that silently didn't save makes a test meaningless. */
async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

export async function newUser(name = "Test Person", createdAt?: string): Promise<TestUser> {
  const email = `e2e-${randomUUID()}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error) throw error;
  void createdAt;
  return { id: data.user.id, email, name };
}

/** A client signed in as `user`, subject to row-level security like the apps. */
export async function signedIn(user: TestUser): Promise<SupabaseClient> {
  const c = createClient(API_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await c.auth.signInWithPassword({ email: user.email, password: PASSWORD });
  if (error) throw error;
  return c;
}

/** The cookies @supabase/ssr would set after a real sign-in. */
export async function sessionCookies(user: TestUser): Promise<{ name: string; value: string }[]> {
  const jar = new Map<string, string>();
  const c = createServerClient(API_URL, PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (set: { name: string; value: string }[]) => {
        for (const { name, value } of set) jar.set(name, value);
      },
    },
  });
  const { error } = await c.auth.signInWithPassword({ email: user.email, password: PASSWORD });
  if (error) throw error;
  return [...jar].filter(([, v]) => v).map(([name, value]) => ({ name, value }));
}

let categoryIds: Map<string, string> | null = null;
export async function categoryId(name: string): Promise<string> {
  if (!categoryIds) {
    const rows = await must<{ id: string; name: string }[] | null>(
      admin.from("categories").select("id, name").is("user_id", null),
    );
    categoryIds = new Map((rows ?? []).map((c) => [c.name, c.id]));
  }
  const id = categoryIds.get(name);
  if (!id) throw new Error(`No default category called ${name}`);
  return id;
}

interface Series {
  label: string;
  amount: number;
  /** YYYY-MM it starts. */
  from: string;
  day?: number;
  /** YYYY-MM it is deleted from (the app's "from this month onward"). */
  stoppedFrom?: string;
  category?: string;
  /** YYYY-MM, last month. */
  ends?: string;
}

async function addSeries(userId: string, type: "income" | "expense", s: Series) {
  const id = randomUUID();
  const category_id = type === "expense" ? await categoryId(s.category ?? "Bills") : null;
  await must(
    admin.from("recurring_templates").insert({
      id,
      user_id: userId,
      type,
      start_date: `${s.from}-01`,
      end_date: s.ends ? `${s.ends}-01` : null,
    }),
  );
  const rev = (month: string, is_active: boolean) => ({
    template_id: id,
    effective_month: `${month}-01`,
    is_active,
    label: s.label,
    amount: s.amount,
    day_of_month: s.day ?? 1,
    category_id,
  });
  await must(
    admin
      .from("recurring_revisions")
      .insert([rev(s.from, true), ...(s.stoppedFrom ? [rev(s.stoppedFrom, false)] : [])]),
  );
  return id;
}

export const seed = {
  income: (user: TestUser, s: Series) => addSeries(user.id, "income", s),
  recurringExpense: (user: TestUser, s: Series) => addSeries(user.id, "expense", s),

  async expenses(
    user: TestUser,
    rows: { date: string; description: string; amount: number; category?: string }[],
  ) {
    const out = [];
    for (const r of rows)
      out.push({
        user_id: user.id,
        date: r.date,
        description: r.description,
        amount: r.amount,
        category_id: await categoryId(r.category ?? "Food"),
      });
    for (let i = 0; i < out.length; i += 500) await must(admin.from("expenses").insert(out.slice(i, i + 500)));
  },

  async goal(user: TestUser, goals: Record<string, number>) {
    await must(admin.from("profiles").update({ yearly_savings_goals: goals }).eq("id", user.id));
  },

  async monthRate(user: TestUser, month: string, percent: number) {
    await must(
      admin
        .from("month_settings")
        .insert({ user_id: user.id, month: `${month}-01`, savings_percent_override: percent }),
    );
  },

  async profile(user: TestUser, patch: Record<string, unknown>) {
    await must(admin.from("profiles").update(patch).eq("id", user.id));
  },

  async account(
    user: TestUser,
    a: { name: string; kind: string; prior?: number; openedOn?: string; institution?: string },
  ): Promise<string> {
    const id = randomUUID();
    await must(
      admin.from("investment_accounts").insert({
        id,
        user_id: user.id,
        name: a.name,
        kind: a.kind,
        institution: a.institution ?? "Test Bank",
        prior_contributions: a.prior ?? 0,
        opened_on: a.openedOn ?? null,
      }),
    );
    return id;
  },

  async contribution(
    user: TestUser,
    accountId: string,
    c: { date: string; amount: number; direction?: string; source?: string },
  ) {
    await must(
      admin.from("investment_transactions").insert({
        user_id: user.id,
        account_id: accountId,
        date: c.date,
        amount: c.amount,
        direction: c.direction ?? "contribution",
        source: c.source ?? "income",
      }),
    );
  },

  async recurringContribution(
    user: TestUser,
    accountId: string,
    r: { amount: number; day: number; from: string; until?: string; frequency?: string; source?: string },
  ) {
    await must(
      admin.from("investment_recurring").insert({
        user_id: user.id,
        account_id: accountId,
        amount: r.amount,
        day_of_month: r.day,
        start_month: `${r.from}-01`,
        end_month: r.until ? `${r.until}-01` : null,
        frequency: r.frequency ?? "monthly",
        source: r.source ?? "income",
      }),
    );
  },

  async plan(
    user: TestUser,
    p: {
      name: string;
      category?: string;
      start?: string;
      end?: string;
      auto?: boolean;
      items?: { label: string; amount: number }[];
      payments?: { date: string; amount: number; locked?: boolean }[];
    },
  ): Promise<string> {
    const id = randomUUID();
    const category_id = await categoryId(p.category ?? "Travel");
    await must(
      admin.from("payment_plans").insert({
        id,
        user_id: user.id,
        name: p.name,
        category_id,
        start_date: p.start ?? null,
        end_date: p.end ?? null,
        auto_plan: p.auto ?? false,
      }),
    );
    if (p.items?.length)
      await must(admin.from("payment_plan_items").insert(p.items.map((i) => ({ plan_id: id, category_id, ...i }))));
    if (p.payments?.length)
      await must(admin.from("payment_plan_payments").insert(p.payments.map((x) => ({ plan_id: id, ...x }))));
    return id;
  },
};
