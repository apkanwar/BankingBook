import { expect, goToMonth, reload, stat, test } from "./support/fixtures";
import { admin, seed, type TestUser } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

/** $4,000 a month. September and October saved 10%; the goal is 30%. */
async function behind(user: TestUser) {
  await seed.goal(user, { "2026": 30 });
  await seed.income(user, { label: "Pay", amount: 4000, from: "2026-09" });
  await seed.expenses(user, [
    { date: "2026-09-10", description: "Spent", amount: 3600 },
    { date: "2026-10-10", description: "Spent", amount: 3600 },
  ]);
}

const openNotifications = (page: import("@playwright/test").Page) => page.getByRole("button", { name: "Notifications" }).click();

test("behind on the goal: the pop-up, then Apply, changes the months left", async ({ open, page, user }) => {
  await behind(user);
  await open("/dashboard", { now: NOW });
  const popup = page.getByRole("status");
  await expect(popup).toContainText("You're Behind on Savings");
  await popup.getByRole("button", { name: "View Adjustment" }).click();
  await expect(page.getByText("November: 30% → 50%")).toBeVisible(); // (1,200 x 4 - 800) / 8,000
  await expect(page.getByText("December: 30% → 50%")).toBeVisible();
  await page.getByRole("button", { name: "Apply Now" }).click();
  await expect(page.getByText("Savings plan applied - 50% for the rest of the year.")).toBeVisible();
  await page.keyboard.press("Escape");
  await reload(page);
  await expect(popup).toHaveCount(0);
  await expect(stat(page, "Saved")).toContainText("target 50%");
  await goToMonth(page, 12, 2026);
  await expect(stat(page, "Saved")).toContainText("target 50%");
  await goToMonth(page, 10, 2026);
  await expect(stat(page, "Saved")).toContainText("target 30%");
});

test("recurring investments count toward the goal, so less is asked of the rate", async ({ open, page, user }) => {
  await behind(user);
  const id = await seed.account(user, { name: "Save", kind: "savings" });
  await seed.recurringContribution(user, id, { amount: 400, day: 5, from: "2026-11" });
  await open("/dashboard", { now: NOW });
  await openNotifications(page);
  await expect(page.getByText("November: 30% → 40%")).toBeVisible();
});

test("dismissing keeps it in Notifications; clearing hides it until something changes", async ({ open, page, user }) => {
  await behind(user);
  await open("/dashboard", { now: NOW });
  await page.getByRole("status").getByRole("button", { name: "Dismiss" }).click();
  await reload(page);
  await expect(page.getByRole("status")).toHaveCount(0);
  await openNotifications(page);
  await expect(page.getByText("You're Behind on Savings")).toBeVisible();
  await page.getByRole("button", { name: "Clear savings plan" }).click();
  await page.keyboard.press("Escape");
  await reload(page);
  await openNotifications(page);
  await expect(page.getByText("You're Behind on Savings")).toHaveCount(0);
  await page.keyboard.press("Escape");
  // A different rate is a new situation.
  await page.getByRole("slider", { name: "Savings goal this month" }).fill("35");
  await openNotifications(page);
  await expect(page.getByText("You're Behind on Savings")).toBeVisible();
});

test("set above what's needed: it says you can save less", async ({ open, page, user }) => {
  await seed.goal(user, { "2026": 30 });
  await seed.income(user, { label: "Pay", amount: 4000, from: "2026-09" });
  await seed.expenses(user, [
    { date: "2026-09-10", description: "Spent", amount: 2850 },
    { date: "2026-10-10", description: "Spent", amount: 2850 },
  ]);
  await seed.monthRate(user, "2026-11", 50);
  await seed.monthRate(user, "2026-12", 50);
  await open("/dashboard", { now: NOW });
  await openNotifications(page);
  await expect(page.getByText("You Can Save Less in November")).toBeVisible();
  await expect(page.getByText("November: 50% → 35%")).toBeVisible(); // 2,500 left / 8,000 is 31.25%
});

test("a goal the year can't reach suggests changing the goal", async ({ open, page, user }) => {
  await seed.goal(user, { "2026": 80 });
  await seed.income(user, { label: "Pay", amount: 4000, from: "2026-09" });
  await seed.expenses(user, ["09", "10", "11", "12"].map((m) => ({ date: `2026-${m}-10`, description: "Spent", amount: 3000 })));
  await open("/dashboard", { now: NOW });
  await openNotifications(page);
  await expect(page.getByText("Your 2026 Savings Goal Is Out of Reach")).toBeVisible();
  await page.getByRole("button", { name: "Change Goal to 25%" }).click();
  await expect(page.getByText("Goal changed to 25% for 2026.")).toBeVisible();
  await expect
    .poll(async () => (await admin.from("profiles").select("yearly_savings_goals").eq("id", user.id).single()).data!.yearly_savings_goals)
    .toEqual({ "2026": 25 });
});

test("on January 1 a month that follows the goal gets no advice", async ({ open, page, user }) => {
  await behind(user);
  const id = await seed.account(user, { name: "Save", kind: "savings" });
  await seed.recurringContribution(user, id, { amount: 400, day: 5, from: "2026-11" });
  await open("/dashboard", { now: "2027-01-01T10:00:00-05:00" });
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(page.getByText("Using your 2027 goal of 30%")).toBeVisible(); // carried over
});

test("turning the alerts off in Profile silences them", async ({ open, page, user }) => {
  await behind(user);
  await open("/profile", { now: NOW });
  await page.getByRole("tab", { name: "Notifications" }).click();
  await page.getByRole("switch", { name: "Savings Plan Alerts" }).click();
  await reload(page);
  await expect(page.getByRole("status")).toHaveCount(0);
  await openNotifications(page);
  await expect(page.getByText("You're Behind on Savings")).toHaveCount(0);
});
