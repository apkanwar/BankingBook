import { add, card, confirm, dialog, expect, fillField, goToMonth, reload, test } from "./support/fixtures";
import { admin, seed } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

test("income: add, carry forward, change from a month on, delete from a month on", async ({ open, page }) => {
  await open("/income", { now: NOW });
  await expect(page.getByText("No income for this month.")).toBeVisible();
  await add(page, "Income");
  await fillField(dialog(page), "Source", "Paycheque");
  await fillField(dialog(page), "Amount", "2500.25");
  await fillField(dialog(page), "Date", "2026-11-15");
  await dialog(page).getByRole("button", { name: "Add Income" }).click();
  const row = page.getByRole("row", { name: /Paycheque/ });
  await expect(row).toContainText("11-15");
  await reload(page);
  await expect(row).toContainText("$2,500.25");

  // A raise from January leaves 2026 alone.
  await page.getByRole("button", { name: "Next month" }).click();
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(row).toContainText("$2,500.25");
  await row.getByRole("button", { name: "Edit" }).click();
  await fillField(dialog(page), "Amount", "3000");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await expect(row).toContainText("$3,000.00");
  await reload(page); // back on November
  await expect(row).toContainText("$2,500.25");

  await goToMonth(page, 11, 2026);
  await page.getByRole("button", { name: "Next month" }).click();
  await row.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("This applies from December onward.")).toBeVisible();
  await confirm(page);
  await expect(row).toHaveCount(0);
  await reload(page);
  await expect(row).toContainText("$2,500.25"); // November keeps it
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(row).toHaveCount(0);
});

test("income on the 31st falls on a short month's last day", async ({ open, page, user }) => {
  await seed.income(user, { label: "Month end", amount: 100, from: "2026-10", day: 31 });
  await seed.recurringExpense(user, { label: "Card", amount: 10, from: "2026-10", day: 31 });
  await open("/income", { now: NOW });
  await expect.soft(page.getByRole("row", { name: /Month end/ })).toContainText("11-30");
  await page.goto("/expenses");
  await expect.soft(page.getByRole("row", { name: /Card/ })).toContainText("11-30");
});

test("expenses: add, edit every field, delete", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await add(page, "Expense");
  await fillField(dialog(page), "Description", "Freshco");
  await fillField(dialog(page), "Amount", "82.17");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  const row = page.getByRole("row", { name: /Freshco|No Frills/ });
  await expect(row).toContainText("11-20");
  await row.getByRole("button", { name: "Edit" }).click();
  await fillField(dialog(page), "Description", "No Frills");
  await fillField(dialog(page), "Category", "Shopping");
  await fillField(dialog(page), "Amount", "90");
  await fillField(dialog(page), "Date", "2026-11-04");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await reload(page);
  await expect(row).toContainText("11-04");
  await expect(row).toContainText("Shopping");
  await expect(row).toContainText("$90.00");
  await row.getByRole("button", { name: "Delete" }).click();
  await confirm(page);
  await reload(page);
  await expect(page.getByText("No expenses this month.")).toBeVisible();
});

test("the form refuses a missing description or a zero amount", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await add(page, "Expense");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  await expect(dialog(page)).toBeVisible();
  await fillField(dialog(page), "Description", "Free");
  await fillField(dialog(page), "Amount", "0");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  await expect(dialog(page)).toBeVisible();
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("No expenses this month.")).toBeVisible();
});

test("recurring expenses: end month, changes from a month on, delete from a month on", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await add(page, "Expense");
  await dialog(page).getByRole("button", { name: "Recurring", exact: true }).click();
  await fillField(dialog(page), "Description", "Gym");
  await fillField(dialog(page), "Amount", "50");
  await fillField(dialog(page), "Date", "2026-11-10");
  await fillField(dialog(page), "Ends (optional)", "2027-02");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  const row = page.getByRole("row", { name: /Gym/ });
  await reload(page);
  await expect(card(page, /^Recurring \/ Planned/)).toContainText("$50.00");

  await page.getByRole("button", { name: "Next month" }).click();
  await row.getByRole("button", { name: "Edit" }).click();
  await fillField(dialog(page), "Amount", "60");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await reload(page);
  await expect(row).toContainText("$50.00");
  for (const amount of ["$60.00", "$60.00", "$60.00"]) {
    await page.getByRole("button", { name: "Next month" }).click();
    await expect(row).toContainText(amount); // December, January, February
  }
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(row).toHaveCount(0); // ended after February

  await page.getByRole("button", { name: "Previous month" }).click();
  await row.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("this removes it from February onward")).toBeVisible();
  await confirm(page);
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(row).toBeVisible();
});

test("changing an expense's type moves it", async ({ open, page, user }) => {
  await seed.expenses(user, [{ date: "2026-11-05", description: "Netflix", amount: 20, category: "Subscription" }]);
  const plan = await seed.plan(user, { name: "TV", items: [{ label: "TV", amount: 500 }] });
  await open("/expenses", { now: NOW });
  const row = page.getByRole("row", { name: /Netflix/ });
  await row.getByRole("button", { name: "Edit" }).click();
  await dialog(page).getByRole("button", { name: "Recurring", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await reload(page);
  await expect(card(page, /^Recurring \/ Planned/).getByRole("row", { name: /Netflix/ })).toBeVisible();
  await expect(card(page, /^One-Time/)).toHaveCount(0);
  await row.getByRole("button", { name: "Edit" }).click();
  await dialog(page).getByRole("button", { name: "Plan payoff", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await reload(page);
  await expect(card(page, /^Payment Plan Payoffs/)).toContainText("TV Payoff");
  const { data } = await admin.from("payment_plan_payments").select("amount, date").eq("plan_id", plan);
  expect(data).toEqual([{ amount: 20, date: "2026-11-05" }]);
});

test("search, sort and bulk delete", async ({ open, page, user }) => {
  await seed.expenses(user, [
    { date: "2026-11-01", description: "Alpha", amount: 30 },
    { date: "2026-11-02", description: "Bravo", amount: 10, category: "Travel" },
    { date: "2026-11-03", description: "Charlie", amount: 20 },
    { date: "2026-11-04", description: "Delta", amount: 40 },
  ]);
  await open("/expenses", { now: NOW });
  const names = async () =>
    (await page.locator("tbody tr td:nth-child(2)").allInnerTexts()).map((t) => t.split("\n")[0]!.trim());
  const sort = page.getByRole("combobox", { name: "Sort expenses" });
  expect(await names()).toEqual(["Delta", "Charlie", "Bravo", "Alpha"]);
  await sort.selectOption("oldest");
  expect(await names()).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  await sort.selectOption("highest");
  expect(await names()).toEqual(["Delta", "Alpha", "Charlie", "Bravo"]);
  await sort.selectOption("lowest");
  expect(await names()).toEqual(["Bravo", "Charlie", "Alpha", "Delta"]);
  await page.getByPlaceholder("Search").fill("travel");
  expect(await names()).toEqual(["Bravo"]);
  await page.getByPlaceholder("Search").fill("zzz");
  await expect(page.getByText("No expenses match “zzz”.")).toBeVisible();
  await page.getByPlaceholder("Search").fill("");

  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByRole("checkbox").nth(0).click();
  await page.getByRole("checkbox").nth(2).click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Delete Selected (3)" }).click();
  await confirm(page);
  await reload(page);
  expect(await names()).toEqual(["Delta"]);
});

test("categories aren't duplicated by case, and new ones get a colour", async ({ open, page, user }) => {
  await open("/expenses", { now: NOW });
  for (const category of ["Gifts", "gifts"]) {
    await add(page, "Expense");
    await fillField(dialog(page), "Description", `For ${category}`);
    await fillField(dialog(page), "Category", category);
    await fillField(dialog(page), "Amount", "5");
    await dialog(page).getByRole("button", { name: "Add Expense" }).click();
    await expect(dialog(page)).toHaveCount(0);
  }
  await reload(page);
  await expect(page.getByRole("row", { name: /For gifts.*Gifts/i })).toHaveCount(2);
  const { data } = await admin.from("categories").select("name, color").eq("user_id", user.id);
  expect(data).toHaveLength(1);
  expect(data![0]!.color).toMatch(/^#/);
});

test("an expense needs a category", async ({ open, page, user }) => {
  await open("/expenses", { now: NOW });
  await add(page, "Expense");
  await fillField(dialog(page), "Description", "Mystery");
  await fillField(dialog(page), "Category", "");
  await dialog(page).getByRole("heading").click(); // closes the category list, which covers Amount
  await fillField(dialog(page), "Amount", "5");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  await expect(dialog(page)).toBeVisible();
  const { data } = await admin.from("categories").select("name").eq("user_id", user.id);
  expect(data).toEqual([]);
});

test("saving a 31st-of-the-month bill in November keeps it on the 31st", async ({ open, page, user }) => {
  await seed.recurringExpense(user, { label: "Card", amount: 10, from: "2026-10", day: 31 });
  await open("/expenses", { now: NOW });
  const row = page.getByRole("row", { name: /Card/ });
  await row.getByRole("button", { name: "Edit" }).click();
  await fillField(dialog(page), "Amount", "12");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await reload(page);
  await expect(row).toContainText("11-30");
  await page.getByRole("button", { name: "Next month" }).click();
  await expect(row).toContainText("12-31");
  await expect(row).toContainText("$12.00");
});
