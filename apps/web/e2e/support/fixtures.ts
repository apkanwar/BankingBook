import { test as base, expect, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { newUser, sessionCookies, type TestUser } from "./backend";

/** With a faked clock the server's month can differ from the browser's, which
 *  React reports as a text mismatch (#418) and then corrects. */
const CLOCK_MISMATCH = /Minified React error #418.*args\[\]=text/;

interface Fixtures {
  /** A fresh account, so tests never share data. */
  user: TestUser;
  /** Sign `user` in and open `path`, with the browser's clock at `now`. */
  open: (path: string, opts?: { now?: string; as?: TestUser; waitFor?: "nothing" }) => Promise<Page>;
  /** Errors the page logged; the test fails if any are left at the end. A test
   *  that expects some removes them. */
  pageErrors: string[];
  fakeClock: { on: boolean };
}

export async function signInContext(context: BrowserContext, user: TestUser) {
  const cookies = await sessionCookies(user);
  await context.addCookies(cookies.map((c) => ({ ...c, domain: "localhost", path: "/", sameSite: "Lax" as const })));
}

export function collectErrors(page: Page, into: string[]) {
  page.on("pageerror", (e) => into.push(`uncaught: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") into.push(`console: ${m.text()}`);
  });
}

export const test = base.extend<Fixtures>({
  user: async ({}, use) => {
    await use(await newUser());
  },
  fakeClock: async ({}, use) => {
    await use({ on: false });
  },
  pageErrors: async ({ page, fakeClock }, use) => {
    const errors: string[] = [];
    collectErrors(page, errors);
    await use(errors);
    const real = errors.filter((e) => !(fakeClock.on && CLOCK_MISMATCH.test(e)));
    expect(real, "errors logged by the page").toEqual([]);
  },
  open: async ({ page, context, user, pageErrors, fakeClock }, use) => {
    void pageErrors;
    await use(async (path, opts = {}) => {
      if (opts.now) {
        await page.clock.install({ time: new Date(opts.now) });
        fakeClock.on = true;
      }
      await signInContext(context, opts.as ?? user);
      await page.goto(path);
      if (opts.waitFor !== "nothing") await ready(page);
      return page;
    });
  },
});

export { expect };

/** The book has loaded: the top bar is there and nothing is being fetched. */
export async function ready(page: Page) {
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

/** Writes are fire-and-forget: wait for them, then load the book afresh. */
export async function reload(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(150);
  await page.reload();
  await ready(page);
}

/** The card with this heading. */
export const card = (page: Page, title: string | RegExp): Locator =>
  page.locator("section").filter({
    has: page.getByRole("heading", { level: 2, name: title, exact: typeof title === "string" }),
  });

/** The stat tile (Spendable Left, Income, ...) with this label. */
export const stat = (page: Page, label: string): Locator =>
  page.locator("main div.rounded-2xl").filter({ has: page.getByText(label, { exact: true }) });

export async function goToMonth(page: Page, month: number, year: number) {
  await page.getByRole("combobox", { name: "Year" }).selectOption(String(year));
  await page.getByRole("combobox", { name: "Month" }).selectOption(String(month));
}

/** The open dialog (Add Expense, Edit Cost, ...). */
export const dialog = (page: Page): Locator => page.locator("div.fixed.inset-0.z-50 > div.rounded-2xl");

/** Answer the app's "Are you sure?" dialog. */
export async function confirm(page: Page, button: string | RegExp = "Delete") {
  const box = page.locator("div.fixed.inset-0.z-60");
  await box.getByRole("button", { name: button, exact: typeof button === "string" }).click();
  await expect(box).toHaveCount(0);
}

/** A form field by its label; the app's labels wrap their control. */
export const field = (scope: Locator, label: string): Locator =>
  scope.locator("label").filter({ has: scope.page().locator("span", { hasText: new RegExp(`^${label.replace(/[()/]/g, "\\$&")}$`) }) });

export const fillField = (scope: Locator, label: string, value: string) =>
  field(scope, label).locator("input, select").first().fill(value);

/** Top bar: Add, then this item. */
export async function add(page: Page, what: "Expense" | "Income" | "Payment Plan" | "Import Transactions") {
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await page.getByRole("button", { name: new RegExp(`^${what}`) }).click();
}
