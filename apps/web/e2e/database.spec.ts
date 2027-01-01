import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { admin, newUser, seed, signedIn, type TestUser } from "./support/backend";

/** Row-level security, with no app in between: what a person could do by
 *  calling the API themselves. */
const OWNED = [
  "expenses", "recurring_templates", "payment_plans", "month_settings", "notifications",
  "investment_accounts", "investment_transactions", "investment_recurring",
];
const CHILDREN = ["recurring_revisions", "payment_plan_items", "payment_plan_payments"];

async function fullBook(name: string) {
  const user = await newUser(name);
  await seed.goal(user, { "2026": 40 });
  await seed.income(user, { label: "Salary", amount: 5000, from: "2026-10" });
  await seed.recurringExpense(user, { label: "Rent", amount: 1000, from: "2026-10" });
  await seed.expenses(user, [
    { date: "2026-11-05", description: "Groceries", amount: 250 },
    { date: "2026-12-05", description: "Trip dinner", amount: 60 },
  ]);
  await seed.monthRate(user, "2026-11", 50);
  const account = await seed.account(user, { name: "TFSA", kind: "tfsa" });
  await seed.contribution(user, account, { date: "2026-11-02", amount: 700 });
  await seed.recurringContribution(user, account, { amount: 50, day: 1, from: "2026-11" });
  const trip = await seed.plan(user, { name: "Japan", start: "2026-12-01", end: "2026-12-10", items: [{ label: "Flights", amount: 900 }], payments: [{ date: "2026-11-01", amount: 5 }] });
  const secret = await seed.plan(user, { name: "Surprise", items: [{ label: "Cake", amount: 80 }], payments: [{ date: "2026-11-01", amount: 5 }] });
  return { user, account, trip, secret };
}

async function share(owner: TestUser, guest: TestUser, tabs: string[], plan_ids: string[] | null = null) {
  const { error } = await admin.from("book_shares").insert({ owner_id: owner.id, invitee_email: guest.email, tabs, plan_ids });
  if (error) throw error;
  await admin.from("book_shares").update({ status: "accepted", invitee_id: guest.id }).eq("owner_id", owner.id);
}

test("a stranger reads nothing and changes nothing", async () => {
  const { user: owner, account, trip } = await fullBook("Owner");
  const stranger = await newUser("Stranger");
  const db = await signedIn(stranger);
  for (const table of [...OWNED, ...CHILDREN]) {
    const { data } = await db.from(table).select("*");
    const mine = (data ?? []).filter((r) => r.user_id === stranger.id);
    expect((data ?? []).length - mine.length, `${table} rows of others`).toBe(0);
  }
  expect((await db.from("profiles").select("id")).data).toEqual([{ id: stranger.id }]);

  for (const table of OWNED) {
    await db.from(table).delete().eq("user_id", owner.id);
    const { count } = await admin.from(table).select("*", { count: "exact", head: true }).eq("user_id", owner.id);
    expect(count, `${table} after a stranger's delete`).toBeGreaterThan(0);
  }
  await db.from("profiles").update({ yearly_savings_goals: { "2026": 1 } }).eq("id", owner.id);
  expect((await admin.from("profiles").select("yearly_savings_goals").eq("id", owner.id).single()).data!.yearly_savings_goals).toEqual({ "2026": 40 });

  // Writing into someone else's book.
  const { data: food } = await admin.from("categories").select("id").eq("name", "Food").is("user_id", null).single();
  const attempts = [
    db.from("expenses").insert({ user_id: owner.id, date: "2026-11-01", description: "x", amount: 1, category_id: food!.id }),
    db.from("investment_accounts").insert({ user_id: owner.id, name: "x", kind: "tfsa" }),
    db.from("investment_transactions").insert({ user_id: stranger.id, account_id: account, date: "2026-11-01", amount: 1 }),
    db.from("payment_plan_items").insert({ plan_id: trip, label: "x", amount: 1 }),
    db.from("payment_plan_payments").insert({ plan_id: trip, date: "2026-11-01", amount: 1 }),
    db.from("notifications").insert({ user_id: owner.id, title: "x", body: "x" }),
    db.from("contribution_limits").insert({ kind: "tfsa", year: 2099, amount: 1 }),
    db.from("categories").insert({ user_id: null, name: "For everyone", color: "#000" }),
  ];
  for (const a of attempts) expect((await a).error, "should be refused").not.toBeNull();
});

test("signed out, nothing is readable", async () => {
  await fullBook("Owner");
  const { createClient } = await import("@supabase/supabase-js");
  const { API_URL, PUBLISHABLE_KEY } = await import("./support/backend");
  const anon = createClient(API_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  for (const table of [...OWNED, ...CHILDREN, "profiles", "book_shares"])
    expect((await anon.from(table).select("*")).data ?? [], table).toEqual([]);
  expect((await anon.rpc("delete_account")).error).not.toBeNull();
});

test("a guest sees only the tabs shared, and can't write", async () => {
  const { user: owner, trip } = await fullBook("Owner");
  const guest = await newUser("Guest");
  await share(owner, guest, ["plans"], [trip]);
  const db = await signedIn(guest);
  const rows = async (table: string) => (await db.from(table).select("*").neq("user_id", guest.id)).data ?? [];
  expect((await rows("payment_plans")).map((p) => p.name)).toEqual(["Japan"]);
  expect(((await db.from("payment_plan_items").select("label")).data ?? []).map((i) => i.label)).toEqual(["Flights"]);
  // Only the spending inside the shared trip's dates.
  expect((await rows("expenses")).map((e) => e.description)).toEqual(["Trip dinner"]);
  for (const table of ["recurring_templates", "investment_accounts", "investment_transactions", "investment_recurring", "month_settings"])
    expect(await rows(table), table).toEqual([]);

  await admin.from("book_shares").update({ tabs: ["expenses", "investments"], plan_ids: null }).eq("owner_id", owner.id);
  expect(await rows("payment_plans")).toEqual([]);
  expect(await rows("expenses")).toHaveLength(2);
  expect((await rows("recurring_templates")).map((t) => t.type)).toEqual(["expense"]); // never income
  expect(await rows("investment_accounts")).toHaveLength(1);

  await db.from("expenses").update({ amount: 1 }).eq("user_id", owner.id);
  await db.from("expenses").delete().eq("user_id", owner.id);
  await db.from("investment_accounts").delete().eq("user_id", owner.id);
  const { data } = await admin.from("expenses").select("amount").eq("user_id", owner.id).order("date");
  expect(data!.map((e) => Number(e.amount))).toEqual([250, 60]);

  // Can't widen their own access.
  await db.from("book_shares").update({ tabs: ["plans", "expenses", "investments"] }).eq("owner_id", owner.id);
  expect((await admin.from("book_shares").select("tabs").eq("owner_id", owner.id).single()).data!.tabs).toEqual(["expenses", "investments"]);
  // Income and the savings goal aren't in the shared profile.
  const shared = JSON.stringify((await db.rpc("shared_book_profile", { owner: owner.id })).data);
  expect(shared).not.toContain("openingBalance\":1");
});

test("an invite gives nothing until it's accepted, and only its invitee can accept", async () => {
  const { user: owner } = await fullBook("Owner");
  const guest = await newUser("Guest");
  const other = await newUser("Other");
  const ownerDb = await signedIn(owner);
  const id = randomUUID();
  const { error } = await ownerDb.from("book_shares").insert({ id, owner_id: owner.id, invitee_email: guest.email, tabs: ["expenses"], plan_ids: null });
  expect(error).toBeNull();
  const guestDb = await signedIn(guest);
  expect((await guestDb.from("expenses").select("*")).data).toEqual([]);
  await (await signedIn(other)).rpc("respond_to_invite", { share_id: id, accept: true });
  expect((await admin.from("book_shares").select("status").eq("id", id).single()).data!.status).toBe("pending");
  expect((await guestDb.rpc("respond_to_invite", { share_id: id, accept: true })).error).toBeNull();
  expect((await guestDb.from("expenses").select("*")).data).toHaveLength(2);
  // Owners can't accept on someone's behalf.
  expect((await ownerDb.from("book_shares").update({ status: "accepted" }).eq("id", id)).error).not.toBeNull();
});

test("deleting an account removes its rows, its shares and nobody else's", async () => {
  const a = await fullBook("Leaver");
  const b = await fullBook("Stayer");
  await share(a.user, b.user, ["expenses"]);
  await share(b.user, a.user, ["expenses"]);
  expect((await (await signedIn(a.user)).rpc("delete_account")).error).toBeNull();
  for (const table of OWNED) {
    const count = async (id: string) => (await admin.from(table).select("*", { count: "exact", head: true }).eq("user_id", id)).count;
    expect(await count(a.user.id), `${table} of the leaver`).toBe(0);
    expect(await count(b.user.id), `${table} of the stayer`).toBeGreaterThan(0);
  }
  expect((await admin.from("profiles").select("id").eq("id", a.user.id)).data).toEqual([]);
  expect((await admin.from("book_shares").select("id").eq("owner_id", a.user.id)).data).toEqual([]);
  expect((await (await signedIn(b.user)).from("expenses").select("*").eq("user_id", a.user.id)).data).toEqual([]);
});

test("the 2027 TFSA limit is in the database", async () => {
  const { data } = await admin.from("contribution_limits").select("year, amount").eq("kind", "tfsa").gte("year", 2026).order("year");
  expect(data!.map((r) => [r.year, Number(r.amount)])).toEqual([[2026, 7000], [2027, 7500]]);
});
