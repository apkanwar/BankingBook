import { card, confirm, dialog, expect, fillField, reload, stat, test } from "./support/fixtures";
import { seed, type TestUser } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

async function year(user: TestUser) {
  await seed.goal(user, { "2026": 30 });
  await seed.income(user, { label: "Pay", amount: 3000, from: "2026-09" });
  await seed.recurringExpense(user, { label: "Rent", amount: 1000, from: "2026-09" });
  await seed.expenses(user, [
    { date: "2026-09-05", description: "Starbucks", amount: 6 },
    { date: "2026-10-05", description: "Starbucks", amount: 7 },
    { date: "2026-10-09", description: "Tim Hortons", amount: 3 },
    { date: "2026-11-05", description: "Starbucks", amount: 8 },
    { date: "2026-12-05", description: "Starbucks", amount: 9 },
  ]);
}

test("year-to-date stops at this month; Full Year View adds the rest", async ({ open, page, user }) => {
  await year(user);
  await open("/yearly", { now: NOW });
  await expect(page.getByText("Year-to-date across 3 months")).toBeVisible();
  await expect(stat(page, "Income")).toContainText("$9,000.00");
  await expect(stat(page, "Spent")).toContainText("$3,024.00");
  await expect(stat(page, "Saved")).toContainText("$5,976.00");
  await expect(stat(page, "Savings Rate")).toContainText("66.4%spent 33.6%");
  await page.getByRole("switch", { name: "Full year view" }).click();
  await expect(page.getByText("Full year across 4 months")).toBeVisible();
  await expect(stat(page, "Income")).toContainText("$12,000.00");
  await expect(stat(page, "Spent")).toContainText("$4,033.00");
  await expect(card(page, "Expenses by Category (Year)")).toContainText("Bills");
  await page.getByRole("button", { name: "About Savings Rate" }).click();
  await expect(page.getByRole("tooltip")).toContainText("The share of the year's income you didn't spend");
});

test("Expense Lookup: search, tick, by month, and presets", async ({ open, page, user }) => {
  await year(user);
  await open("/yearly", { now: NOW });
  const search = page.getByPlaceholder("Search Expenses");
  await search.fill("star");
  await page.getByRole("checkbox", { name: /Starbucks/ }).check();
  await search.fill("tim");
  await page.getByRole("checkbox", { name: /Tim Hortons/ }).check();
  await search.fill("");
  const row = (name: string | RegExp) => page.getByRole("row", { name });
  await expect(row(/^Starbucks/)).toContainText("$21.00");
  await expect(row(/^Total/)).toContainText("$24.00");
  await page.getByRole("button", { name: "By month" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: /^Oct/ })).toContainText("$10.00");

  await page.getByRole("button", { name: "Save preset" }).click();
  await fillField(dialog(page), "Name", "Coffee");
  await dialog(page).getByRole("button", { name: "Save as New" }).click();
  await reload(page);
  const preset = page.getByRole("button", { name: "Coffee", exact: true });
  await expect(preset).toHaveAttribute("aria-pressed", "false");
  await preset.click();
  await expect(row(/^Total/)).toContainText("$24.00");
  await expect(preset).toHaveAttribute("aria-pressed", "true");
  await preset.click();
  await expect(row(/^Total/)).toHaveCount(0);
  await page.getByRole("button", { name: "Delete Coffee preset" }).click();
  await confirm(page);
  await reload(page);
  await expect(preset).toHaveCount(0);
});

test("a year with nothing in it says so", async ({ open, page }) => {
  await open("/yearly", { now: NOW });
  await expect(page.getByRole("heading", { level: 1, name: "2026 Overview" })).toBeVisible();
  await expect(page.getByText(/No activity|Nothing|No .*2026/i).first()).toBeVisible();
});
