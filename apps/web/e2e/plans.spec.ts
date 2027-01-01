import { add, card, confirm, dialog, expect, fillField, goToMonth, reload, stat, test } from "./support/fixtures";
import { admin, seed, type TestUser } from "./support/backend";

const NOW = "2026-10-15T12:00:00-04:00";

const payments = async (planId: string) =>
  ((await admin.from("payment_plan_payments").select("date, amount, locked").eq("plan_id", planId).order("date")).data ?? []).map(
    (p) => ({ date: p.date as string, amount: Number(p.amount) }),
  );

test("a plan from start to finish: create, costs, payoffs, paid off, delete", async ({ open, page }) => {
  await open("/plans", { now: NOW });
  await expect(page.getByText("No payment plans yet.")).toBeVisible();
  await add(page, "Payment Plan");
  await fillField(dialog(page), "Name", "New Laptop");
  await fillField(dialog(page), "Category", "Shopping");
  await dialog(page).getByRole("button", { name: "Create Plan" }).click();
  await expect(page.getByText("No Unpaid Expenses 🎉")).toBeVisible();

  const cost = async (label: string, amount: string) => {
    await page.getByPlaceholder("Cost item").fill(label);
    await page.getByPlaceholder("0.00").first().fill(amount);
    await page.getByPlaceholder("0.00").first().press("Enter");
  };
  await cost("Laptop", "1200");
  await cost("Cas", "50");
  await page.getByRole("listitem").filter({ hasText: "Cas" }).getByRole("button", { name: "Edit cost" }).click();
  await fillField(dialog(page), "Item", "Case");
  await fillField(dialog(page), "Amount", "60");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("$0.00 paid · $1,260.00 left")).toBeVisible();

  const payoffs = page.locator("form").filter({ has: page.getByRole("button", { name: "Oct 1, 2026" }) });
  await payoffs.getByPlaceholder("0.00").fill("260");
  await payoffs.getByPlaceholder("0.00").press("Enter");
  await expect(page.getByText("$260.00 paid · $1,000.00 left")).toBeVisible();
  await reload(page);
  await expect(page.getByText("$260.00 paid · $1,000.00 left")).toBeVisible();

  // The payoff is part of October's spending.
  await page.getByRole("link", { name: "Expenses" }).first().click();
  await expect(card(page, /^Payment Plan Payoffs/)).toContainText("New Laptop Payoff");

  await page.getByRole("link", { name: "Payment Plans" }).first().click();
  await page.getByRole("button", { name: "Edit payoff" }).click();
  await fillField(dialog(page), "Amount", "1260");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("Paid off 🎉")).toBeVisible();
  await page.getByRole("button", { name: "Delete payoff" }).click();
  await confirm(page);
  await page.getByRole("listitem").filter({ hasText: "Case" }).getByRole("button", { name: "Delete cost" }).click();
  await confirm(page);
  await expect(page.getByText("$0.00 paid · $1,200.00 left")).toBeVisible();

  await page.getByRole("button", { name: "Delete plan" }).click();
  await confirm(page);
  await reload(page);
  await expect(page.getByText("No payment plans yet.")).toBeVisible();
});

async function autoPlanUser(user: TestUser) {
  await seed.goal(user, { "2026": 20 });
  await seed.income(user, { label: "Pay", amount: 4000, from: "2026-10" });
  await seed.recurringExpense(user, { label: "Rent", amount: 2000, from: "2026-10" });
}

test("Auto-Plan spreads the balance to December, adjusts to spending, and clears when turned off", async ({ open, page, user }) => {
  await autoPlanUser(user); // $1,200 spendable a month
  const id = await seed.plan(user, { name: "Trip", items: [{ label: "Flights", amount: 1500 }] });
  await open("/plans", { now: NOW });
  await page.getByRole("switch", { name: "Auto-Plan Trip" }).click();
  await expect(page.getByText("$1,500.00 scheduled through December")).toBeVisible();
  await expect
    .poll(async () => (await payments(id)).map((r) => r.date))
    .toEqual(["2026-10-31", "2026-11-30", "2026-12-31"]);
  let rows = await payments(id);
  expect(rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(1500, 2);
  const october = rows[0]!.amount;

  // A big October expense pushes that month's share later; the total holds.
  await add(page, "Expense");
  await fillField(dialog(page), "Description", "Car repair");
  await fillField(dialog(page), "Amount", "1100");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  await expect.poll(async () => (await payments(id))[0]?.amount ?? 0).toBeLessThan(october);
  await page.waitForTimeout(300);
  rows = await payments(id);
  expect(rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(1500, 2);

  // Reloading doesn't reschedule or duplicate anything.
  await reload(page);
  await page.waitForTimeout(500);
  expect(await payments(id)).toEqual(rows);

  await page.getByRole("switch", { name: "Auto-Plan Trip" }).click();
  await expect(page.getByText("$0.00 paid · $1,500.00 left")).toBeVisible();
  await expect.poll(() => payments(id)).toEqual([]);
});

test("Auto-Plan waits for investments, and leaves its schedule alone if they can't be read", async ({ open, page, user, pageErrors }) => {
  await autoPlanUser(user);
  const account = await seed.account(user, { name: "Save", kind: "savings" });
  await seed.recurringContribution(user, account, { amount: 900, day: 5, from: "2026-11" }); // little room left from November
  const id = await seed.plan(user, { name: "Trip", auto: true, items: [{ label: "Flights", amount: 1500 }] });
  await open("/plans", { now: NOW });
  await expect.poll(async () => (await payments(id)).reduce((s, r) => s + r.amount, 0)).toBeCloseTo(1500, 2);
  await page.waitForTimeout(500);
  const rows = await payments(id);
  expect(rows[0]!.amount).toBeGreaterThan(rows[1]!.amount); // October has more room

  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/payment_plan_payments") && r.method() !== "GET") writes.push(r.method());
  });
  let broken = false;
  await page.route("**/rest/v1/investment_recurring*", async (route) => {
    if (broken) return route.fulfill({ status: 400, body: '{"message":"down"}' });
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  for (broken of [false, true]) {
    await reload(page);
    await page.waitForTimeout(1500);
    expect(writes).toEqual([]);
    expect(await payments(id)).toEqual(rows);
  }
  pageErrors.length = 0; // the failed request itself
});

test("Auto-Plan on the year's last day, and after it", async ({ open, user }) => {
  await autoPlanUser(user);
  const id = await seed.plan(user, {
    name: "Trip",
    auto: true,
    items: [{ label: "Flights", amount: 900 }],
    payments: [{ date: "2026-11-30", amount: 300 }],
  });
  await open("/plans", { now: "2026-12-31T20:30:00-05:00" }); // January 1 in UTC
  await expect.poll(() => payments(id)).toEqual([
    { date: "2026-11-30", amount: 300 },
    { date: "2026-12-31", amount: 600 },
  ]);
});

test("Auto-Plan in January spreads what's left over the new year", async ({ open, page, user }) => {
  await autoPlanUser(user);
  const id = await seed.plan(user, {
    name: "Trip",
    auto: true,
    items: [{ label: "Flights", amount: 1500 }],
    payments: [{ date: "2026-12-31", amount: 300 }],
  });
  await open("/plans", { now: "2027-01-01T10:00:00-05:00" });
  await expect.poll(async () => (await payments(id)).length).toBe(13);
  const rows = await payments(id);
  expect(rows[0]).toEqual({ date: "2026-12-31", amount: 300 });
  expect(rows[1]!.date).toBe("2027-01-31");
  expect(rows.at(-1)!.date).toBe("2027-12-31");
  expect(rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(1500, 2);
  await expect(page.getByText(/^\$300\.00 paid/)).toBeVisible();
});

test("trip dates pull in expenses, and each can be left out or added", async ({ open, page, user }) => {
  await seed.recurringExpense(user, { label: "Phone", amount: 60, from: "2026-09", day: 3 });
  await seed.expenses(user, [
    { date: "2026-10-02", description: "Museum", amount: 40, category: "Entertainment" },
    { date: "2026-10-04", description: "Ramen", amount: 25 },
    { date: "2026-10-09", description: "After trip", amount: 99 },
  ]);
  const id = await seed.plan(user, { name: "Japan", items: [{ label: "Flights", amount: 1000 }] });
  await open(`/plans/${id}`, { now: NOW });
  await expect(stat(page, "Real Cost")).toContainText("$1,000.00");
  await fillField(page.locator("main"), "From", "2026-10-01");
  await fillField(page.locator("main"), "To", "2026-10-05");
  await expect(stat(page, "Trip Spending")).toContainText("$65.002 expenses");
  await expect(stat(page, "Real Cost")).toContainText("$1,065.00");
  const trip = card(page, "Trip Expenses");
  await expect(trip.getByRole("row", { name: /After trip/ })).toHaveCount(0);
  await trip.getByRole("row", { name: /Phone/ }).getByRole("checkbox").check();
  await trip.getByRole("row", { name: /Ramen/ }).getByRole("checkbox").uncheck();
  await expect(stat(page, "Real Cost")).toContainText("$1,100.00");
  await reload(page);
  await expect(stat(page, "Real Cost")).toContainText("$1,100.00");
  await expect(card(page, "Real Cost by Category")).toContainText("Entertainment$40.00");

  await trip.getByRole("row", { name: /Museum/ }).getByRole("button", { name: "Edit expense" }).click();
  await fillField(dialog(page), "Amount", "45");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await expect(stat(page, "Real Cost")).toContainText("$1,105.00");
  await page.getByRole("button", { name: "Clear", exact: true }).last().click();
  await expect(trip).toHaveCount(0);
  await reload(page);
  await expect(stat(page, "Real Cost")).toContainText("$1,000.00");
});

test("a payoff dated later is scheduled until its day comes", async ({ open, page, user }) => {
  const id = await seed.plan(user, {
    name: "Sofa",
    items: [{ label: "Sofa", amount: 800 }],
    payments: [
      { date: "2026-10-15", amount: 300 },
      { date: "2026-12-01", amount: 500 },
    ],
  });
  await open(`/plans/${id}`, { now: NOW });
  await expect(stat(page, "Paid Off")).toContainText("$300.00of $800.00 · $500.00 scheduled");
  await goToMonth(page, 12, 2026);
  await page.getByRole("link", { name: "Dashboard" }).first().click();
  await expect(card(page, "Payment Plans")).toContainText("Paid off 🎉"); // as of December
});

test("a plan that doesn't exist goes back to the list", async ({ open, page }) => {
  await open("/plans/00000000-0000-0000-0000-000000000000", { now: NOW });
  await expect(page).toHaveURL(/\/plans$/);
  await expect(page.getByText("No payment plans yet.")).toBeVisible();
});
