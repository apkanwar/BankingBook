import { add, dialog, expect, fillField, ready, reload, test } from "./support/fixtures";
import { seed, type TestUser } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";
const PAGES = ["/dashboard", "/income", "/expenses", "/plans", "/investments", "/yearly", "/profile"];

/** A bit of everything, with long names and large amounts. */
async function busy(user: TestUser) {
  const long = "A Very Long Description That Keeps Going Well Past The Edge";
  await seed.goal(user, { "2026": 40 });
  await seed.profile(user, {
    birthday: "1990-05-05",
    investment_settings: { trackingStartMonth: "2026-01", openingBalance: 123456.78 },
    quick_actions: [
      { id: "a", kind: "expense", color: "#0064DE", icon: "coffee", description: long, amount: 5, category: "Food" },
      { id: "b", kind: "plan_payoff", color: "#0064DE", icon: "plane" },
    ],
  });
  await seed.income(user, { label: long, amount: 123456.78, from: "2026-01" });
  for (const [i, category] of ["Bills", "Food", "Travel", "Shopping", "Transportation", "Entertainment"].entries()) {
    await seed.recurringExpense(user, { label: `${category} ${long}`, amount: 1234.56 + i, from: "2026-01", category });
    await seed.expenses(user, [{ date: `2026-11-0${i + 1}`, description: `${category} once`, amount: 99999.99, category }]);
  }
  const acct = await seed.account(user, { name: long, kind: "tfsa" });
  await seed.contribution(user, acct, { date: "2026-11-02", amount: 99999.99 });
  await seed.recurringContribution(user, acct, { amount: 1234.56, day: 5, from: "2026-01" });
  return seed.plan(user, {
    name: long,
    start: "2026-11-01",
    end: "2026-11-05",
    items: [{ label: long, amount: 98765.43 }],
    payments: [{ date: "2026-11-02", amount: 1000 }],
  });
}

for (const [name, viewport] of [
  ["desktop", { width: 1280, height: 900 }],
  ["tablet", { width: 820, height: 1180 }],
  ["phone", { width: 375, height: 667 }],
] as const)
  test.describe(name, () => {
    test.use({ viewport });

    test("every page loads, fits its width and logs no errors", async ({ open, page, user }) => {
      const plan = await busy(user);
      await open("/dashboard", { now: NOW });
      for (const path of [...PAGES, `/plans/${plan}`]) {
        await page.goto(path);
        await ready(page);
        const overflow = await page.evaluate(() => {
          const main = document.querySelector("main")!;
          return Math.max(
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
            main.scrollWidth - main.clientWidth,
          );
        });
        expect.soft(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
      }
      await page.goto("/profile");
      await ready(page);
      for (const tab of ["Settings", "Sharing", "Notifications"]) {
        await page.getByRole("tab", { name: tab }).click();
        await expect(page.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
      }
    });
  });

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  test("the tab bar gets everywhere, and adding an expense works", async ({ open, page }) => {
    await open("/dashboard", { now: NOW });
    const bar = page.getByRole("navigation").last();
    for (const [label, url] of [["Income", "income"], ["Expenses", "expenses"], ["Plans", "plans"], ["Invest", "investments"], ["Yearly", "yearly"], ["Profile", "profile"], ["Home", "dashboard"]] as const) {
      await bar.getByRole("link", { name: label }).tap();
      await expect(page).toHaveURL(new RegExp(`/${url}$`));
    }
    await add(page, "Expense");
    const box = (await dialog(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.y + box.height).toBeLessThanOrEqual(667);
    await fillField(dialog(page), "Description", "Tapped in");
    await fillField(dialog(page), "Amount", "4");
    await dialog(page).getByRole("button", { name: "Add Expense" }).click();
    await bar.getByRole("link", { name: "Expenses" }).tap();
    await reload(page);
    await expect(page.getByText("Tapped In").or(page.getByText("Tapped in"))).toBeVisible();
  });
});
