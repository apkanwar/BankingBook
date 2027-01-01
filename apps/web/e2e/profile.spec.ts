import { add, confirm, expect, reload, stat, test } from "./support/fixtures";
import { admin, seed } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

test("name, picture and birthday are saved", async ({ open, page }) => {
  await open("/profile", { now: NOW });
  await page.getByRole("button", { name: "Change name" }).click();
  await page.getByLabel("Your name").fill("Sam Lee");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Use Rocket avatar" }).click();
  await page.getByLabel("Birthday", { exact: true }).fill("1995-04-12");
  await reload(page);
  await expect(page.getByText("Sam Lee")).toBeVisible();
  await expect(page.getByRole("img", { name: "Sam Lee" })).toHaveAttribute("src", /Rocket/);
  await expect(page.getByText("Apr 12, 1995")).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await reload(page);
  await expect(page.getByText("Add Birthday")).toBeVisible();
});

test("each year keeps its own savings goal", async ({ open, page, user }) => {
  await seed.goal(user, { "2026": 30 });
  await seed.income(user, { label: "Pay", amount: 1000, from: "2026-11" });
  await open("/profile", { now: NOW });
  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.getByRole("slider", { name: "2026 savings goal" })).toHaveValue("30");
  await page.getByRole("button", { name: "Next year" }).click();
  await expect(page.getByRole("slider", { name: "2027 savings goal" })).toHaveValue("30"); // carried
  await page.getByRole("slider", { name: "2027 savings goal" }).fill("45");
  await reload(page);
  await page.goto("/dashboard");
  await expect(stat(page, "Saved")).toContainText("target 30%");
  await expect
    .poll(async () => (await admin.from("profiles").select("yearly_savings_goals").eq("id", user.id).single()).data!.yearly_savings_goals)
    .toEqual({ "2026": 30, "2027": 45 });
});

test("merchant rules: add, use in an import, delete", async ({ open, page }) => {
  await open("/profile", { now: NOW });
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByPlaceholder("Tim's").fill("SBUX");
  await page.getByPlaceholder("Tim Hortons").fill("Starbucks");
  await page.getByRole("button", { name: "Add", exact: true }).last().click();
  await expect(page.getByText("Your rules (1)")).toBeVisible();
  await reload(page);
  await add(page, "Import Transactions");
  await page.locator('input[type="file"]').setInputFiles({
    name: "card.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Date,Description,Amount\n2026-11-02,SBUX #1234 TORONTO,-6.45\n"),
  });
  await expect(page.locator("tbody input").nth(2)).toHaveValue("Starbucks");
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByText("Your rules (1)").click();
  await page.getByRole("button", { name: "Delete rule" }).click();
  await reload(page);
  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.getByText(/Your rules/)).toHaveCount(0);
});

test("notifications: read, delete one, clear all", async ({ open, page, user }) => {
  await admin.from("notifications").insert([
    { user_id: user.id, title: "Upcoming Bill", body: "Rent due tomorrow.", created_at: "2026-11-02T02:30:00Z" },
    { user_id: user.id, title: "Trip Starting", body: "Japan starts tomorrow.", created_at: "2026-11-05T15:00:00Z" },
  ]);
  await open("/dashboard", { now: NOW });
  const bell = page.getByRole("button", { name: "Notifications" });
  await expect(bell).toContainText("3"); // with the welcome
  await bell.click();
  await expect(page.getByText("2026-11-01")).toBeVisible(); // 10:30 PM the evening before, here
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await page.keyboard.press("Escape");
  await reload(page);
  await expect(bell).not.toContainText("3");
  await bell.click();
  await page.getByRole("button", { name: "Clear notification" }).first().click();
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await confirm(page);
  await expect(page.getByText("You're all caught up.")).toBeVisible();
  await page.keyboard.press("Escape");
  await reload(page);
  const { count } = await admin.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", user.id);
  expect(count).toBe(0);
});

test("deleting the account removes everything and signs out", async ({ open, page, user, pageErrors }) => {
  await seed.income(user, { label: "Pay", amount: 1000, from: "2026-11" });
  await seed.expenses(user, [{ date: "2026-11-02", description: "Food", amount: 10 }]);
  const acct = await seed.account(user, { name: "TFSA", kind: "tfsa" });
  await seed.contribution(user, acct, { date: "2026-11-03", amount: 5 });
  await seed.plan(user, { name: "Trip", items: [{ label: "x", amount: 5 }], payments: [{ date: "2026-11-04", amount: 1 }] });
  await open("/profile", { now: NOW });
  await page.getByRole("button", { name: "Delete Account" }).click();
  await confirm(page, "Cancel");
  await expect(page).toHaveURL(/profile/);
  await page.getByRole("button", { name: "Delete Account" }).click();
  await confirm(page, "Delete My Account");
  await expect(page).toHaveURL(/\/$/);
  for (const table of ["expenses", "recurring_templates", "payment_plans", "investment_accounts", "investment_transactions", "notifications"]) {
    const { count } = await admin.from(table).select("*", { count: "exact", head: true }).eq("user_id", user.id);
    expect(count, table).toBe(0);
  }
  expect((await admin.auth.admin.getUserById(user.id)).data.user).toBeNull();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  // A request in flight finds that the account is gone.
  for (let i = pageErrors.length - 1; i >= 0; i--) if (/403/.test(pageErrors[i]!)) pageErrors.splice(i, 1);
});
