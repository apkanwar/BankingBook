import type { Browser, Page } from "@playwright/test";
import { card, collectErrors, confirm, expect, ready, reload, signInContext, test } from "./support/fixtures";
import { admin, newUser, seed, type TestUser } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

async function book(user: TestUser) {
  await seed.goal(user, { "2026": 40 });
  await seed.income(user, { label: "Secret salary", amount: 5000, from: "2026-10" });
  await seed.recurringExpense(user, { label: "Rent", amount: 1000, from: "2026-10" });
  await seed.expenses(user, [{ date: "2026-11-05", description: "Groceries", amount: 250 }]);
  const acct = await seed.account(user, { name: "Her TFSA", kind: "tfsa" });
  await seed.contribution(user, acct, { date: "2026-11-02", amount: 700 });
  const trip = await seed.plan(user, { name: "Japan", items: [{ label: "Flights", amount: 900 }] });
  await seed.plan(user, { name: "Surprise Party", items: [{ label: "Cake", amount: 80 }] });
  return { trip };
}

/** A second person in their own browser. */
async function otherBrowser(browser: Browser, user: TestUser, path: string, emails: unknown[] = []) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, locale: "en-CA", timezoneId: "America/Toronto" });
  const page = await context.newPage();
  const errors: string[] = [];
  collectErrors(page, errors);
  await stubEmail(page, emails);
  await page.clock.install({ time: new Date(NOW) });
  await signInContext(context, user);
  await page.goto(path);
  await ready(page);
  return { page, context, errors };
}

/** The invite email is a separate service; only check what it's asked for. */
const stubEmail = (page: Page, sent: unknown[]) =>
  page.route("**/functions/v1/send-invite-email", async (route) => {
    if (route.request().method() === "POST") sent.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: "{}" });
  });

async function invite(page: Page, email: string, hide: string[] = []) {
  await page.getByRole("tab", { name: "Sharing" }).click();
  await page.getByLabel("Emails to invite").fill(email);
  for (const tab of hide) await page.locator("label").filter({ hasText: new RegExp(`^${tab}$`) }).click();
  await page.getByRole("button", { name: "Send Invites" }).click();
}

test("invite, accept, look around read-only, and lose access when removed", async ({ open, page, user, browser }) => {
  await book(user);
  const guest = await newUser("Guest Gail");
  const emails: unknown[] = [];
  await stubEmail(page, emails);
  await open("/profile", { now: NOW });
  await invite(page, guest.email);
  await expect(page.getByText(`Invite sent to ${guest.email}.`)).toBeVisible();
  await expect(card(page, "Invites Sent")).toContainText("pending");
  await expect.poll(() => emails.length).toBe(1);

  const g = await otherBrowser(browser, guest, "/dashboard");
  await g.page.getByRole("button", { name: "Notifications" }).click();
  await expect(g.page.getByText("Test Person shared their Banking Book")).toBeVisible();
  await g.page.getByRole("button", { name: "Accept" }).click();
  await expect(g.page.getByText("Viewing Test Person's Book")).toBeVisible();

  // Sees what was shared, and only that.
  const nav = g.page.getByRole("navigation").first();
  await expect(nav.getByRole("link", { name: "Income" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Expenses" }).click();
  await expect(g.page.getByRole("row", { name: /Groceries/ })).toBeVisible();
  await expect(g.page.getByRole("row", { name: /Rent/ })).toBeVisible();
  await expect(g.page.getByRole("button", { name: /^(Edit|Delete|Add|Select)$/ })).toHaveCount(0);
  await nav.getByRole("link", { name: "Investments" }).click();
  await expect(card(g.page, "Accounts")).toContainText("Her TFSA");
  await expect(card(g.page, "Chequing")).toHaveCount(0); // comes from income
  await expect(g.page.getByRole("button", { name: "Add Account" })).toHaveCount(0);
  await nav.getByRole("link", { name: "Payment Plans" }).click();
  await expect(g.page.getByRole("link", { name: "Japan" })).toBeVisible();
  await expect(g.page.getByPlaceholder("Cost item")).toHaveCount(0);
  await expect(g.page.getByText("Secret salary")).toHaveCount(0);
  await g.page.goto("/income"); // typed straight into the address bar
  await expect(g.page).not.toHaveURL(/income/);

  // The open book is remembered, and leaving it brings their own back.
  await reload(g.page);
  await expect(g.page.getByText("Viewing Test Person's Book")).toBeVisible();
  await g.page.getByRole("button", { name: "Back to Mine" }).click();
  await expect(g.page.getByText("Viewing Test Person's Book")).toHaveCount(0);

  // The owner takes Investments away, then everything.
  await reload(page);
  await page.getByRole("tab", { name: "Sharing" }).click();
  const sent = card(page, "Invites Sent");
  await expect(sent).toContainText("accepted");
  await sent.getByRole("button", { name: "Edit" }).click();
  await sent.locator("label").filter({ hasText: /^Investments$/ }).click();
  await page.waitForLoadState("networkidle");
  await reload(g.page);
  await g.page.goto("/profile?tab=sharing");
  await ready(g.page);
  await expect(card(g.page, "Shared With You")).not.toContainText("Investments");
  await sent.getByRole("button", { name: "Remove Guest Gail" }).click();
  await confirm(page, "Remove");
  await page.waitForLoadState("networkidle");
  await reload(g.page);
  await expect(card(g.page, "Shared With You")).toHaveCount(0);
  expect(g.errors.filter((e) => !/#418/.test(e))).toEqual([]);
  await g.context.close();
});

test("only the plans picked are shared", async ({ open, page, user, browser }) => {
  await book(user);
  const guest = await newUser("Guest Gail");
  await stubEmail(page, []);
  await open("/profile", { now: NOW });
  await page.getByRole("tab", { name: "Sharing" }).click();
  await page.getByRole("button", { name: /All Plans/ }).click();
  await page.getByRole("listbox").getByText("Surprise Party").click();
  await page.mouse.click(5, 5);
  await invite(page, guest.email, ["Expenses", "Investments"]);
  await expect(page.getByText(`Invite sent to ${guest.email}.`)).toBeVisible();
  const g = await otherBrowser(browser, guest, "/dashboard");
  await g.page.getByRole("button", { name: "Notifications" }).click();
  await g.page.getByRole("button", { name: "Accept" }).click();
  await expect(g.page).toHaveURL(/\/plans$/);
  await expect(g.page.getByRole("link", { name: "Japan" })).toBeVisible();
  await expect(g.page.getByText("Surprise Party")).toHaveCount(0);
  await g.context.close();
});

test("declining, and the mistakes the form catches", async ({ open, page, user, browser }) => {
  const guest = await newUser("Guest Gail");
  await stubEmail(page, []);
  await open("/profile", { now: NOW });
  await invite(page, "not-an-email");
  await expect(page.getByText(/not-an-email: /)).toBeVisible();
  await invite(page, user.email);
  await expect(page.getByText(/can't invite yourself/i)).toBeVisible();
  await invite(page, guest.email);
  await expect(page.getByText(`Invite sent to ${guest.email}.`)).toBeVisible();
  await invite(page, guest.email);
  await expect(page.getByText(/already/i)).toBeVisible();
  const g = await otherBrowser(browser, guest, "/dashboard");
  await g.page.getByRole("button", { name: "Notifications" }).click();
  await g.page.getByRole("button", { name: "Decline invite" }).click();
  await g.page.waitForLoadState("networkidle");
  await g.context.close();
  await reload(page);
  await page.getByRole("tab", { name: "Sharing" }).click();
  await expect(card(page, "Invites Sent")).toContainText("declined");
});

test("leaving a book", async ({ open, page, user }) => {
  const owner = await newUser("Olive Owner");
  await book(owner);
  await admin.from("book_shares").insert({ owner_id: owner.id, invitee_email: user.email, tabs: ["plans", "expenses", "investments"] });
  await admin.from("book_shares").update({ status: "accepted", invitee_id: user.id }).eq("owner_id", owner.id);
  await open("/profile?tab=sharing", { now: NOW });
  const shared = card(page, "Shared With You");
  await shared.getByRole("button", { name: "View" }).click();
  await expect(page.getByText("Viewing Olive Owner's Book")).toBeVisible();
  await page.goto("/profile?tab=sharing");
  await ready(page);
  await shared.getByRole("button", { name: "Leave" }).click();
  await confirm(page, "Leave");
  await expect(shared).toHaveCount(0);
  await reload(page);
  await expect(page.getByText("Viewing")).toHaveCount(0);
});
