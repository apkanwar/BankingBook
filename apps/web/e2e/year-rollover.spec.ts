import type { Page } from "@playwright/test";
import { card, expect, goToMonth, stat, test } from "./support/fixtures";
import { seed, type TestUser } from "./support/backend";

const JAN_1 = "2027-01-01T10:00:00-05:00";
const DEC_31 = "2026-12-31T10:00:00-05:00";

/** Ends 2026 with $27,500 in Chequing; a one-time $14,500 added in December
 *  carries into January, which puts today's figure $19,000 higher. */
async function lateStarter(user: TestUser) {
  await seed.goal(user, { "2026": 30 });
  await seed.profile(user, {
    birthday: "1990-05-05",
    investment_settings: { trackingStartMonth: "2026-10", openingBalance: 20000 },
  });
  await seed.income(user, { label: "Pay", amount: 6000, from: "2026-10", day: 15 });
  await seed.income(user, { label: "Bonus", amount: 14500, from: "2026-12", day: 20 });
  await seed.recurringExpense(user, { label: "Rent", amount: 1500, from: "2026-10" });
  await seed.expenses(user, [
    { date: "2026-10-10", description: "Groceries", amount: 2000 },
    { date: "2026-11-10", description: "Groceries", amount: 2000 },
    { date: "2026-12-10", description: "Groceries", amount: 16500 },
  ]);
  const tfsa = await seed.account(user, { name: "My TFSA", kind: "tfsa" });
  await seed.contribution(user, tfsa, { date: "2026-11-05", amount: 1000, source: "other" });
  await seed.contribution(user, tfsa, { date: "2027-01-01", amount: 200, source: "other" });
  await seed.recurringContribution(user, tfsa, { amount: 100, day: 20, from: "2026-11", source: "other" });
}

const fullYear = (page: Page) => page.getByRole("switch", { name: "Full year view" });

test("a finished year has no switch and shows its final December 31 numbers", async ({ open, user }) => {
  await lateStarter(user);
  const page = await open("/investments", { now: JAN_1 });

  // 2027, today: January counts in full, and the switch is there.
  await expect(card(page, "Chequing")).toContainText("$46,500.00");
  await expect(fullYear(page)).toBeVisible();

  await goToMonth(page, 12, 2026);
  await expect(fullYear(page)).toHaveCount(0);
  await expect(card(page, "Chequing · End of 2026")).toContainText("$27,500.00");
  await expect(card(page, "Contribution Room · End of 2026")).toContainText("$1,200.00");
  await expect(card(page, "Accounts")).toContainText("+$1,200.00 in 2026");
  await expect(card(page, "Accounts")).toContainText("Total Put Away by Dec 31$1,200.00");
  await expect(card(page, "Recurring Contributions")).toContainText("Total in 2026$200.00");
  await expect(page.getByText(/\(est\.\)/i)).toHaveCount(0);
});

test("a switch left on in 2027 doesn't change 2026", async ({ open, user }) => {
  await lateStarter(user);
  const page = await open("/investments", { now: JAN_1 });
  await fullYear(page).click();
  await expect(card(page, "Chequing · End of 2027 (Est.)")).toBeVisible();
  await expect(card(page, "Recurring Contributions")).toContainText("Total in 2027 (Est.)$1,200.00");
  await goToMonth(page, 12, 2026);
  await expect(card(page, "Chequing · End of 2026")).toContainText("$27,500.00");
  await goToMonth(page, 1, 2027);
  await expect(fullYear(page)).toHaveAttribute("aria-checked", "true");
});

test("on December 31 the year is still under way", async ({ open, user }) => {
  await lateStarter(user);
  const page = await open("/investments", { now: DEC_31 });
  await expect(card(page, "Chequing")).toContainText("$27,500.00");
  await fullYear(page).click();
  // Over budget in December, so the estimate is what's really left.
  await expect(card(page, "Chequing · End of 2026 (Est.)")).toContainText("$27,500.00");
});

test("years before Chequing was tracked say so; later years are estimates", async ({ open, user }) => {
  await lateStarter(user);
  await seed.expenses(user, [
    { date: "2025-06-01", description: "Old", amount: 5 },
    { date: "2028-06-01", description: "Planned", amount: 5 },
  ]);
  const page = await open("/investments", { now: JAN_1 });
  await goToMonth(page, 6, 2025);
  await expect(card(page, "Chequing · End of 2025")).toContainText("Chequing is tracked from October 2026.");
  await goToMonth(page, 6, 2028);
  await expect(fullYear(page)).toHaveCount(0);
  await expect(card(page, "Chequing · End of 2028 (Est.)")).toBeVisible();
});

test("2027's TFSA room uses the $7,500 limit", async ({ open, user }) => {
  await lateStarter(user);
  const page = await open("/investments", { now: JAN_1 });
  // $109,000 through 2026 + $7,500, less $1,200 + $200 contributed.
  await expect(card(page, "Contribution Room · 2027")).toContainText("TFSA ($116,500.00)");
  await expect(card(page, "Contribution Room · 2027")).toContainText("$115,100.00 left");
});

test("deleting one-time income in January keeps December's and fixes Chequing", async ({ open, user }) => {
  await lateStarter(user);
  const page = await open("/income", { now: JAN_1 });
  await page.getByRole("row", { name: /Bonus/ }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("This applies from January onward.")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).last().click();
  await expect(page.getByRole("row", { name: /Bonus/ })).toHaveCount(0);
  await goToMonth(page, 12, 2026);
  await expect(page.getByRole("row", { name: /Bonus/ })).toBeVisible();

  await page.getByRole("link", { name: "Investments" }).first().click();
  await expect(card(page, "Chequing · End of 2026")).toContainText("$27,500.00");
  await goToMonth(page, 1, 2027);
  await expect(card(page, "Chequing")).toContainText("$32,000.00"); // + 6,000 - 1,500
});

test("Yearly and Investments treat each year the same way", async ({ open, user }) => {
  await lateStarter(user);
  const page = await open("/yearly", { now: JAN_1 });
  await expect(page.getByText("Year-to-date across 1 month")).toBeVisible();
  await expect(fullYear(page)).toBeVisible();
  await goToMonth(page, 12, 2026);
  await expect(fullYear(page)).toHaveCount(0);
  await expect(page.getByText("Full year across 3 months")).toBeVisible();
  await expect(stat(page, "Income")).toContainText("$32,500.00");
});

test("in the evening, today is still the local day", async ({ open, page, user }) => {
  // 9 PM on December 31 in Toronto is already January 1 in UTC.
  await seed.plan(user, {
    name: "Laptop",
    items: [{ label: "Laptop", amount: 900 }],
    payments: [
      { date: "2026-12-31", amount: 100 },
      { date: "2027-01-01", amount: 200 },
    ],
  });
  await open("/plans", { now: "2026-12-31T21:00:00-05:00" });
  await expect(page.getByText("$100.00 paid · $200.00 scheduled · $600.00 left")).toBeVisible();
});
