import { add, card, confirm, dialog, expect, field, fillField, goToMonth, reload, stat, test } from "./support/fixtures";
import { admin, seed, type TestUser } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

/** $5,000 income, 40% goal, $1,200 rent and $300 food in November. */
async function november(user: TestUser) {
  await seed.goal(user, { "2026": 40 });
  await seed.income(user, { label: "Paycheque", amount: 5000, from: "2026-10", day: 15 });
  await seed.recurringExpense(user, { label: "Rent", amount: 1200, from: "2026-10" });
  await seed.expenses(user, [
    { date: "2026-11-05", description: "Groceries", amount: 250 },
    { date: "2026-11-18", description: "Takeout", amount: 50 },
  ]);
}

test("a brand-new account starts empty, with a welcome", async ({ open, page }) => {
  await open("/dashboard", { now: NOW });
  await expect(page.getByText("No expenses yet - add one to get started.")).toBeVisible();
  await expect(stat(page, "Income")).toContainText("$0.00");
  await expect(page.getByText("Using your 2026 goal of 50%")).toBeVisible();
  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByText(/Welcome to BankingBook/)).toBeVisible();
});

test("the month's numbers add up", async ({ open, page, user }) => {
  await november(user);
  await open("/dashboard", { now: NOW });
  await expect(page.getByText("On track - $1,500.00 left to spend")).toBeVisible();
  await expect(stat(page, "Spendable Left")).toContainText("$1,500.00of $3,000.00 budget");
  await expect(stat(page, "Income")).toContainText("$5,000.001 sources");
  await expect(stat(page, "Saved")).toContainText("$3,500.00target 40%");
  await expect(stat(page, "Savings Rate")).toContainText("70%");
  await expect(card(page, "Recent Expenses").getByRole("row")).toHaveCount(4);
});

test("an over-budget month says where the money came from", async ({ open, page, user }) => {
  await november(user);
  await seed.expenses(user, [{ date: "2026-11-19", description: "Car repair", amount: 2000 }]);
  await open("/dashboard", { now: NOW });
  await expect(page.getByText("Over budget by $500.00 - covered from this month's savings")).toBeVisible();
  await expect(stat(page, "Spendable Left")).toContainText("$0.00");
  await seed.expenses(user, [{ date: "2026-11-20", description: "Roof", amount: 4000 }]);
  await reload(page);
  await expect(page.getByText("covered from chequing")).toBeVisible();
  await expect(stat(page, "Saved")).toContainText("$0.00");
  await expect(stat(page, "Savings Rate")).toContainText("(50)%");
});

test("stepping through months rolls the year over", async ({ open, page, user }) => {
  await november(user);
  await open("/dashboard", { now: NOW });
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("December 2026");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("January 2027");
  await expect(stat(page, "Income")).toContainText("$5,000.00"); // income carries on
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("December 2026");
  await goToMonth(page, 10, 2026);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("October 2026");
});

test("the savings slider changes one month, and Reset puts it back", async ({ open, page, user }) => {
  await november(user);
  await open("/dashboard", { now: NOW });
  const slider = page.getByRole("slider", { name: "Savings goal this month" });
  await expect(slider).toHaveValue("40");
  await slider.fill("60");
  await expect(stat(page, "Spendable Left")).toContainText("of $2,000.00 budget");
  await expect(page.getByText("Overriding your 2026 goal for this month")).toBeVisible();
  await reload(page);
  await expect(slider).toHaveValue("60");
  await goToMonth(page, 10, 2026);
  await expect(slider).toHaveValue("40"); // other months keep the goal
  await goToMonth(page, 11, 2026);
  await page.getByRole("button", { name: "Reset" }).click();
  await reload(page);
  await expect(slider).toHaveValue("40");
});

test("the Savings Rate tip splits the rate, by mouse and by keyboard", async ({ open, page, user }) => {
  await november(user);
  const acct = await seed.account(user, { name: "TFSA", kind: "tfsa" });
  await seed.recurringContribution(user, acct, { amount: 250, day: 5, from: "2026-11" });
  await open("/dashboard", { now: NOW });
  const tip = page.getByRole("tooltip");
  const icon = page.getByRole("button", { name: "About Savings Rate" });
  await icon.hover();
  await expect(tip).toContainText("Your 40% target doesn't count those investments: you saved 65% toward it and invested 5%.");
  await page.mouse.move(5, 400);
  await expect(tip).toHaveCount(0);
  await icon.focus();
  await page.keyboard.press("Enter");
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
});

test("recent expenses can be edited and deleted from Home", async ({ open, page, user }) => {
  await november(user);
  await open("/dashboard", { now: NOW });
  const recent = card(page, "Recent Expenses");
  await recent.getByRole("row", { name: /Takeout/ }).getByRole("button", { name: "Edit" }).click();
  await fillField(dialog(page), "Amount", "75");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await expect(recent.getByRole("row", { name: /Takeout/ })).toContainText("$75.00");
  await recent.getByRole("row", { name: /Groceries/ }).getByRole("button", { name: "Delete" }).click();
  await confirm(page);
  await reload(page);
  await expect(recent.getByRole("row", { name: /Groceries/ })).toHaveCount(0);
  await expect(recent.getByRole("row", { name: /Takeout/ })).toContainText("$75.00");
});

test("keyboard shortcuts open each form and Escape closes them", async ({ open, page }) => {
  await open("/dashboard", { now: NOW });
  for (const [key, title] of [
    ["E", "Add Expense"],
    ["I", "Add Income"],
    ["P", "New Payment Plan"],
    ["U", "Import Expenses"],
  ] as const) {
    await page.keyboard.press(`Control+Shift+${key}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  }
});

test("quick actions: create, use, undo, edit, reorder and delete", async ({ open, page, user }) => {
  await november(user);
  await open("/dashboard", { now: NOW });
  const openEditor = () => page.getByRole("button", { name: "Edit quick actions" }).click();
  const create = async (name: string, amount: string) => {
    await dialog(page).getByRole("button", { name: "Add Action" }).click();
    await fillField(dialog(page), "Description", name);
    await fillField(dialog(page), "Amount", amount);
    await fillField(dialog(page), "Category", "Food");
    await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
  };
  await openEditor();
  await create("Coffee", "5.50");
  await create("Lunch", "15");
  await dialog(page).getByRole("button", { name: "Done" }).click();

  const quick = card(page, "Quick Actions");
  await quick.getByRole("button", { name: "Coffee" }).click();
  await expect(page.getByText("Added “Coffee” $5.50")).toBeVisible();
  await expect(stat(page, "Spendable Left")).toContainText("$1,494.50");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(stat(page, "Spendable Left")).toContainText("$1,500.00");
  await quick.getByRole("button", { name: "Lunch" }).click();
  await reload(page);
  await expect(card(page, "Recent Expenses").getByRole("row", { name: /Lunch/ })).toContainText("$15.00");

  await openEditor();
  await dialog(page).getByRole("button", { name: "Edit Coffee" }).click();
  await fillField(dialog(page), "Amount", "6");
  await dialog(page).getByRole("button", { name: "…or use an emoji" }).click();
  await dialog(page).getByRole("button", { name: "☕" }).click();
  await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
  const rows = dialog(page).getByRole("listitem");
  await rows.nth(1).dragTo(rows.nth(0));
  await expect(rows.nth(0)).toContainText("Lunch");
  await rows.nth(0).getByRole("button", { name: "Delete" }).click();
  await confirm(page);
  await dialog(page).getByRole("button", { name: "Done" }).click();
  await reload(page);
  await expect(quick.getByRole("button", { name: "Lunch" })).toHaveCount(0);
  await expect(quick.getByRole("button", { name: "Coffee" })).toHaveText("☕");
});

test("Pay Off Next Plan pays what's spendable, in order, and Undo takes it all back", async ({ open, page, user }) => {
  await november(user); // $1,500 spendable
  const first = await seed.plan(user, { name: "Concert", start: "2026-12-01", end: "2026-12-02", items: [{ label: "Tickets", amount: 400 }] });
  const second = await seed.plan(user, { name: "Japan", start: "2027-03-01", end: "2027-03-15", items: [{ label: "Flights", amount: 2000 }] });
  await seed.profile(user, { quick_actions: [{ id: "p", kind: "plan_payoff", color: "#0064DE", icon: "plane" }] });
  await open("/dashboard", { now: NOW });
  await card(page, "Quick Actions").getByRole("button", { name: /^Pay \$1,500\.00/ }).click();
  await expect(page.getByText(/^Paid \$1,500\.00 to/)).toBeVisible();
  await expect(stat(page, "Spendable Left")).toContainText("$0.00");
  await page.waitForLoadState("networkidle");
  const paid = async (id: string) =>
    ((await admin.from("payment_plan_payments").select("amount").eq("plan_id", id)).data ?? []).reduce((s, p) => s + Number(p.amount), 0);
  expect([await paid(first), await paid(second)]).toEqual([400, 1100]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(stat(page, "Spendable Left")).toContainText("$1,500.00");
  await expect.poll(async () => (await paid(first)) + (await paid(second))).toBe(0);
});

test("adding from another month lands in that month", async ({ open, page, user }) => {
  await november(user);
  await open("/dashboard", { now: NOW });
  await goToMonth(page, 10, 2026);
  await add(page, "Expense");
  await expect(field(dialog(page), "Date").getByText("Oct 1, 2026")).toBeVisible();
  await fillField(dialog(page), "Description", "Late entry");
  await fillField(dialog(page), "Amount", "20");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  await expect(card(page, "Recent Expenses").getByRole("row", { name: /Late entry/ })).toBeVisible();
});
