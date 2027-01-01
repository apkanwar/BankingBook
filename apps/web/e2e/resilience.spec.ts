import { add, dialog, expect, field, fillField, ready, reload, stat, test } from "./support/fixtures";
import { admin, seed } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

test.describe("saving something in a brand-new category", () => {
  // The category and the row that uses it are saved together; the row must
  // not get to the database first.
  test.beforeEach(async ({ page }) => {
    await page.route("**/rest/v1/categories*", async (route) => {
      if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 700));
      await route.continue();
    });
  });

  test("an expense survives a reload", async ({ open, page }) => {
    await open("/expenses", { now: NOW });
    await add(page, "Expense");
    await fillField(dialog(page), "Description", "Vet visit");
    await fillField(dialog(page), "Category", "Pets");
    await page.getByRole("button", { name: "+ Add “Pets”" }).click();
    await fillField(dialog(page), "Amount", "120.50");
    await dialog(page).getByRole("button", { name: "Add Expense" }).click();
    await expect(page.getByRole("row", { name: /Vet visit/ })).toContainText("$120.50");
    await page.waitForTimeout(1200);
    await reload(page);
    await expect(page.getByRole("row", { name: /Vet visit/ })).toContainText("Pets");
  });

  test("a recurring expense survives a reload", async ({ open, page }) => {
    await open("/expenses", { now: NOW });
    await add(page, "Expense");
    await dialog(page).getByRole("button", { name: "Recurring", exact: true }).click();
    await fillField(dialog(page), "Description", "Dog insurance");
    await fillField(dialog(page), "Category", "Pets");
    await page.getByRole("button", { name: "+ Add “Pets”" }).click();
    await fillField(dialog(page), "Amount", "40");
    await dialog(page).getByRole("button", { name: "Add Expense" }).click();
    await page.waitForTimeout(1200);
    await reload(page);
    await expect(page.getByRole("row", { name: /Dog insurance/ })).toContainText("Pets");
  });

  test("a payment plan and its cost survive a reload", async ({ open, page }) => {
    await open("/plans", { now: NOW });
    await add(page, "Payment Plan");
    await fillField(dialog(page), "Name", "Puppy");
    await fillField(dialog(page), "Category", "Pets");
    await page.getByRole("button", { name: "+ Add “Pets”" }).click();
    await dialog(page).getByRole("button", { name: "Create Plan" }).click();
    await page.waitForTimeout(1200);
    await reload(page);
    await expect(page.getByRole("link", { name: "Puppy" })).toBeVisible();
    await expect(page.getByText("Pets").first()).toBeVisible();
  });
});

test("a book with more than 1,000 expenses loads all of them", async ({ open, page, user }) => {
  await seed.income(user, { label: "Pay", amount: 9000, from: "2026-01" });
  const rows = Array.from({ length: 1250 }, (_, i) => ({
    date: `2026-${String((i % 11) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
    description: `Coffee ${i}`,
    amount: 1,
  }));
  await seed.expenses(user, rows);
  await open("/yearly", { now: NOW });
  await expect(stat(page, "Spent")).toContainText("$1,250.00");
});

for (const table of ["profiles", "expenses", "recurring_revisions"]) {
  test(`when ${table} can't be read, nothing is saved and there's a retry`, async ({ open, page, user, pageErrors }) => {
    await seed.goal(user, { "2025": 20, "2026": 35 });
    await seed.income(user, { label: "Pay", amount: 5000, from: "2026-09" });
    await seed.plan(user, {
      name: "Trip",
      auto: true,
      items: [{ label: "Flights", amount: 900 }],
      payments: [{ date: "2026-12-31", amount: 900 }],
    });
    let failing = true;
    await page.route(`**/rest/v1/${table}*`, async (route) =>
      failing && route.request().method() === "GET" ? route.fulfill({ status: 503, body: "{}" }) : route.continue(),
    );
    const writes: string[] = [];
    page.on("request", (r) => {
      if (/\/rest\/v1\/(?!rpc)/.test(r.url()) && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
    });
    await open("/dashboard", { now: NOW, waitFor: "nothing" });
    // The client retries for a few seconds before giving up.
    await expect(page.getByRole("heading", { name: "Your Book Couldn't Load" })).toBeVisible({ timeout: 25_000 });
    expect(writes).toEqual([]);
    const { data } = await admin.from("profiles").select("yearly_savings_goals").eq("id", user.id).single();
    expect(data!.yearly_savings_goals).toEqual({ "2025": 20, "2026": 35 });

    failing = false;
    await page.getByRole("button", { name: "Try Again" }).click();
    await ready(page);
    await expect(stat(page, "Income")).toContainText("$5,000.00");
    pageErrors.length = 0; // the 503s themselves
  });
}

test("dragging the savings slider keeps the last value, whatever order saves finish in", async ({ open, page, user }) => {
  let n = 0;
  await page.route("**/rest/v1/month_settings*", async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, n++ === 0 ? 500 : 10));
    await route.continue();
  });
  await open("/dashboard", { now: NOW });
  const slider = page.getByRole("slider", { name: "Savings goal this month" });
  for (const v of ["55", "60", "65"]) await slider.fill(v);
  await page.waitForTimeout(900);
  const { data } = await admin.from("month_settings").select("savings_percent_override").eq("user_id", user.id).single();
  expect(Number(data!.savings_percent_override)).toBe(65);
});

test("undoing a quick action straight away really removes it", async ({ open, page, user }) => {
  await seed.profile(user, {
    quick_actions: [
      { id: "qa1", kind: "expense", color: "#0064DE", icon: "coffee", description: "Coffee", amount: 5.5, category: "Food" },
    ],
  });
  await page.route("**/rest/v1/expenses*", async (route) => {
    if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 500));
    await route.continue();
  });
  await open("/dashboard", { now: NOW });
  await page.getByRole("button", { name: "Coffee", exact: true }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(900);
  const { count } = await admin.from("expenses").select("*", { count: "exact", head: true }).eq("user_id", user.id);
  expect(count).toBe(0);
});

test("amounts below zero are refused, not shown and then lost", async ({ open, page, user }) => {
  await seed.plan(user, { name: "Laptop", items: [{ label: "Laptop", amount: 900 }] });
  await open("/plans", { now: NOW });
  await page.getByPlaceholder("Cost item").fill("Discount");
  await page.getByPlaceholder("0.00").first().fill("-50");
  await page.getByPlaceholder("0.00").first().press("Enter");
  await page.getByPlaceholder("0.00").last().fill("-25");
  await page.getByPlaceholder("0.00").last().press("Enter");
  await page.waitForTimeout(300);
  await expect(page.getByText("Discount")).toHaveCount(0);
  await expect(page.getByText("-$25.00")).toHaveCount(0);
});

test("the browser's Clear can't empty a required date", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await add(page, "Expense");
  await fillField(dialog(page), "Description", "No date");
  await fillField(dialog(page), "Amount", "10");
  await fillField(dialog(page), "Date", "");
  // A required date can't be emptied: it keeps the one it had.
  await expect(field(dialog(page), "Date").getByText("Nov 20, 2026")).toBeVisible();
  await fillField(dialog(page), "Date", "2026-11-03");
  await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  await reload(page);
  await expect(page.getByRole("row", { name: /No date/ })).toContainText("11-03");
});

test("Enter on a focused Cancel cancels", async ({ open, page, user }) => {
  await seed.expenses(user, [{ date: "2026-11-02", description: "Keep me", amount: 12 }]);
  await open("/expenses", { now: NOW });
  await page.getByRole("row", { name: /Keep me/ }).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Cancel" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Delete expense?")).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Keep me/ })).toBeVisible();
  // Delete has the focus when the dialog opens, so Enter alone confirms.
  await page.getByRole("row", { name: /Keep me/ }).getByRole("button", { name: "Delete" }).click();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("row", { name: /Keep me/ })).toHaveCount(0);
});

test("a change that couldn't be saved says so, once, until the page reloads", async ({ open, page, context, user, pageErrors }) => {
  await seed.expenses(user, [{ date: "2026-11-05", description: "Groceries", amount: 50 }]);
  await open("/expenses", { now: NOW });
  const notice = page.getByRole("alert").filter({ hasText: "Your Last Change Wasn't Saved" });
  await expect(notice).toHaveCount(0);

  await context.setOffline(true);
  for (const name of ["Lost one", "Lost two"]) {
    await add(page, "Expense");
    await fillField(dialog(page), "Description", name);
    await fillField(dialog(page), "Amount", "5");
    await dialog(page).getByRole("button", { name: "Add Expense" }).click();
  }
  await expect(notice).toHaveCount(1);
  await page.clock.runFor(60_000);
  await expect(notice).toBeVisible();

  await context.setOffline(false);
  await notice.getByRole("button", { name: "Reload" }).click();
  await ready(page);
  await expect(page.getByText("November 2026 · $50.00 across 1 expense")).toBeVisible();
  await expect(notice).toHaveCount(0);
  pageErrors.length = 0; // the failed saves
});

test("a notification that couldn't be marked read isn't worth a warning", async ({ open, page, pageErrors }) => {
  await open("/dashboard", { now: NOW });
  await page.route("**/rest/v1/notifications*", (route) =>
    route.request().method() === "GET" ? route.continue() : route.abort(),
  );
  const tried = page.waitForEvent("requestfailed");
  await page.getByRole("button", { name: /^Notifications/ }).first().click();
  await page.getByRole("button", { name: "Mark All as Read" }).click();
  await tried;
  await page.waitForTimeout(300);
  await expect(page.getByText("Your Last Change Wasn't Saved")).toHaveCount(0);
  pageErrors.length = 0; // the failed save
});
