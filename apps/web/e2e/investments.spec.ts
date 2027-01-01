import type { Page } from "@playwright/test";
import { card, confirm, dialog, expect, field, fillField, goToMonth, reload, test } from "./support/fixtures";
import { admin, seed, type TestUser } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

async function saver(user: TestUser) {
  await seed.goal(user, { "2026": 40 });
  await seed.profile(user, {
    birthday: "1990-05-05",
    investment_settings: { trackingStartMonth: "2026-10", openingBalance: 1000 },
  });
  await seed.income(user, { label: "Pay", amount: 4000, from: "2026-10" });
  await seed.recurringExpense(user, { label: "Rent", amount: 1500, from: "2026-10" });
}

async function addAccount(page: Page, kind: string, institution: string, more: Record<string, string> = {}) {
  await page.getByRole("button", { name: "Add Account" }).click();
  await field(dialog(page), "Account Type").locator("select").selectOption({ label: kind });
  await fillField(dialog(page), "Institution", institution);
  for (const [label, value] of Object.entries(more)) await fillField(dialog(page), label, value);
  await dialog(page).getByRole("button", { name: "Add Account" }).click();
  await expect(dialog(page)).toHaveCount(0);
}

async function contribute(page: Page, account: string, amount: string, opts: { date?: string; repeat?: string; until?: string; type?: "Withdrawal"; offChequing?: boolean } = {}) {
  await page.getByRole("button", { name: "Move to an Account" }).click();
  const d = dialog(page);
  if (opts.type) await d.getByRole("radio", { name: opts.type }).click();
  await field(d, "Account").locator("select").selectOption({ label: account });
  await fillField(d, "Amount", amount);
  if (opts.date) await d.locator('input[type="date"]').fill(opts.date);
  if (opts.offChequing) await d.getByRole("switch", { name: "Subtract from checking" }).click();
  if (opts.repeat) await d.getByLabel("Repeat").selectOption({ label: opts.repeat });
  if (opts.until) await fillField(d, "Until (Optional)", opts.until);
  await d.getByRole("button", { name: /^Add (Contribution|Withdrawal|Recurring)$/ }).click();
  await expect(d).toHaveCount(0);
}

test("every account type can be added, and survives a reload", async ({ open, page, user }) => {
  await saver(user);
  await open("/investments", { now: NOW });
  await addAccount(page, "TFSA", "Wealthsimple", { "Contributed Before Start Date": "5000" });
  await addAccount(page, "FHSA", "TD", { "Opened On": "2025-03-01" });
  await addAccount(page, "Non-Registered", "Questrade");
  await addAccount(page, "Mutual Funds", "BMO", { "Nickname (Optional)": "Index Funds" });
  await addAccount(page, "Savings Account", "EQ");
  await reload(page);
  const accounts = card(page, "Accounts");
  for (const name of ["Wealthsimple TFSA", "TD FHSA", "Questrade Non-Registered", "Index Funds", "EQ Savings Account"])
    await expect(accounts.getByText(name, { exact: true })).toBeVisible();
  await expect(accounts).toContainText("Total Put Away$5,000.00");
  const room = card(page, "Contribution Room · 2026");
  await expect(room).toContainText("TFSA ($109,000.00)$104,000.00 left");
  await expect(room).toContainText("FHSA ($16,000.00)$16,000.00 left"); // 2025 + 2026
});

test("an FHSA needs its opening date", async ({ open, page, user }) => {
  await saver(user);
  await open("/investments", { now: NOW });
  await page.getByRole("button", { name: "Add Account" }).click();
  await field(dialog(page), "Account Type").locator("select").selectOption({ label: "FHSA" });
  await fillField(dialog(page), "Institution", "TD");
  await dialog(page).getByRole("button", { name: "Add Account" }).click();
  await expect(page.getByText("Opened On is required for an FHSA.")).toBeVisible();
});

test("contributions and withdrawals move Chequing, room and balances", async ({ open, page, user }) => {
  await saver(user);
  await seed.account(user, { name: "My TFSA", kind: "tfsa" });
  await open("/investments", { now: NOW });
  // $1,000 + October 2,500 + November 2,500
  const chequing = card(page, "Chequing");
  await expect(chequing).toContainText("$6,000.00");
  await contribute(page, "My TFSA · TFSA", "1500");
  await expect(chequing).toContainText("$4,500.00");
  await contribute(page, "My TFSA · TFSA", "200", { offChequing: true });
  await expect(chequing).toContainText("$4,500.00"); // never left chequing
  await contribute(page, "My TFSA · TFSA", "300", { type: "Withdrawal" });
  await expect(chequing).toContainText("$4,800.00");
  await reload(page);
  await expect(chequing).toContainText("$4,800.00");
  await expect(card(page, "Accounts")).toContainText("My TFSATest Bank · +$1,400.00 this year$1,400.00");
  await expect(card(page, "Contribution Room · 2026")).toContainText("$107,300.00 left"); // withdrawals return next year

  const activity = card(page, "Activity");
  await activity.getByRole("row", { name: /\$1,500\.00/ }).getByRole("button", { name: "Edit" }).click();
  await fillField(dialog(page), "Amount", "1000");
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await expect(chequing).toContainText("$5,300.00");
  await activity.getByRole("row", { name: /\$1,000\.00/ }).getByRole("button", { name: "Delete" }).click();
  await confirm(page);
  await reload(page);
  await expect(chequing).toContainText("$6,300.00");
});

test("every repeat option lands on the right dates", async ({ open, page, user }) => {
  await saver(user);
  const id = await seed.account(user, { name: "Save", kind: "savings" });
  await open("/investments", { now: NOW });
  const expected: [string, string, string][] = [
    ["Every 2 Weeks", "Every 2 Weeks from Nov 24", "$300.00"], // Nov 24, Dec 8, Dec 22
    ["Monthly", "24th of Each Month", "$200.00"],
    ["Every 3 Months", "24th · Every 3 Months", "$100.00"],
    ["Every 6 Months", "24th · Every 6 Months", "$100.00"],
    ["Yearly", "Yearly on Nov 24th", "$100.00"],
  ];
  await page.getByRole("button", { name: "Move to an Account" }).click();
  const labels = await dialog(page).getByLabel("Repeat").locator("option").allInnerTexts();
  await dialog(page).getByRole("button", { name: "Cancel" }).click();
  expect(labels).toHaveLength(6); // None + five
  for (let i = 0; i < expected.length; i++)
    await contribute(page, "Save · Savings Account", "100", { date: "2026-11-24", repeat: labels[i + 1]! });
  await reload(page);
  const recurring = card(page, "Recurring Contributions");
  await page.getByRole("switch", { name: "Full year view" }).click();
  for (const [, schedule, total] of expected)
    await expect(recurring.locator("div.flex.items-center.gap-3").filter({ hasText: schedule })).toContainText(total);
  await expect(recurring).toContainText("Total in 2026 (Est.)$800.00");
  const { data } = await admin.from("investment_recurring").select("frequency").eq("account_id", id);
  expect(new Set(data!.map((r) => r.frequency)).size).toBe(5);
});

test("editing or stopping a repeat leaves the past alone", async ({ open, page, user }) => {
  await saver(user);
  const id = await seed.account(user, { name: "Save", kind: "savings" });
  await seed.recurringContribution(user, id, { amount: 100, day: 5, from: "2026-09" });
  await open("/investments", { now: NOW });
  await expect(card(page, "Accounts")).toContainText("Total Put Away$300.00");
  const recurring = card(page, "Recurring Contributions");
  await recurring.getByRole("button", { name: "Edit recurring contribution" }).click();
  await fillField(dialog(page), "Amount", "250");
  await dialog(page).getByRole("button", { name: "Save", exact: true }).click();
  await reload(page);
  await expect(recurring).toContainText("$250.00");
  await expect(card(page, "Accounts")).toContainText("Total Put Away$450.00"); // 100 + 100 + 250

  await recurring.getByRole("button", { name: "Edit recurring contribution" }).click();
  await dialog(page).getByRole("button", { name: "Stop from November" }).click();
  await reload(page);
  await expect(recurring).toContainText("None yet.");
  await expect(card(page, "Accounts")).toContainText("Total Put Away$200.00");
});

test("archiving hides an account from new contributions; deleting removes its history", async ({ open, page, user }) => {
  await saver(user);
  const id = await seed.account(user, { name: "Old TFSA", kind: "tfsa" });
  await seed.account(user, { name: "New TFSA", kind: "tfsa" });
  await seed.contribution(user, id, { date: "2026-10-10", amount: 1000 });
  await open("/investments", { now: NOW });
  await page.getByRole("button", { name: "Edit Old TFSA" }).click();
  await dialog(page).getByRole("switch", { name: "Archived" }).click();
  await dialog(page).getByRole("button", { name: "Save Changes" }).click();
  await reload(page);
  await expect(card(page, "Accounts")).toContainText("Archived");
  await expect(card(page, "Contribution Room · 2026")).toContainText("$108,000.00 left"); // still uses room
  await page.getByRole("button", { name: "Move to an Account" }).click();
  expect(await field(dialog(page), "Account").locator("option").allInnerTexts()).toEqual(["Select an account", "New TFSA · TFSA"]);
  await dialog(page).getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Delete Old TFSA" }).click();
  await confirm(page);
  await reload(page);
  await expect(card(page, "Contribution Room · 2026")).toContainText("$109,000.00 left");
  await expect(card(page, "Chequing")).toContainText("$6,000.00");
  const { count } = await admin.from("investment_transactions").select("*", { count: "exact", head: true }).eq("user_id", user.id);
  expect(count).toBe(0);
});

test("Chequing Settings: start date and opening balance", async ({ open, page, user }) => {
  await saver(user);
  await open("/investments", { now: NOW });
  await page.getByRole("button", { name: "Adjust Chequing" }).click();
  await fillField(dialog(page), "Start Date", "2026-11");
  await fillField(dialog(page), "Balance Before Start Date", "2500.50");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await reload(page);
  await expect(card(page, "Chequing")).toContainText("$5,000.50"); // + November's 2,500
});

test("going over a TFSA's room warns on the page and in Notifications", async ({ open, page, user }) => {
  await saver(user);
  await seed.profile(user, { birthday: "2007-01-01" }); // 18 in 2025: $14,000 of room
  const id = await seed.account(user, { name: "TFSA", kind: "tfsa", prior: 13000 });
  await seed.recurringContribution(user, id, { amount: 800, day: 25, from: "2026-11" });
  await open("/investments", { now: NOW });
  await expect(page.getByText("TFSA Room Running Out")).toBeVisible();
  await contribute(page, "TFSA · TFSA", "1500");
  await expect(page.getByText("TFSA Over-Contributed")).toBeVisible();
  await expect(card(page, "Contribution Room · 2026")).toContainText("Over by $500.00");
  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByRole("link", { name: "Review Investments" })).toBeVisible();
});

test("without a birthday, TFSA room asks for one", async ({ open, page, user }) => {
  await saver(user);
  await seed.profile(user, { birthday: null });
  await seed.account(user, { name: "TFSA", kind: "tfsa" });
  await open("/investments", { now: NOW });
  await page.getByRole("link", { name: "Add your birthday on your Profile to estimate TFSA room." }).click();
  await page.getByLabel("Birthday", { exact: true }).fill("1990-05-05");
  await reload(page);
  await page.getByRole("link", { name: "Investments" }).first().click();
  await expect(card(page, "Contribution Room · 2026")).toContainText("TFSA ($109,000.00)");
});

test("recurring investments come out of Spendable Left", async ({ open, page, user }) => {
  await saver(user);
  const id = await seed.account(user, { name: "Save", kind: "savings" });
  await seed.recurringContribution(user, id, { amount: 300, day: 5, from: "2026-11" });
  await seed.recurringContribution(user, id, { amount: 999, day: 5, from: "2026-11", source: "other" });
  await open("/dashboard", { now: NOW });
  // 4,000 - 1,600 (40%) - 300 invested - 1,500 rent
  await expect(page.getByText("On track - $600.00 left to spend")).toBeVisible();
  await goToMonth(page, 10, 2026);
  await expect(page.getByText("On track - $900.00 left to spend")).toBeVisible();
});
