import type { Browser, Page } from "@playwright/test";
import { collectErrors, expect, test } from "./support/fixtures";

// The homepage's motion: it plays once, ends as the page was built, and isn't
// needed for anything (components/landing).

const card = (page: Page) => page.locator("#every-dollar");
const state = (page: Page) =>
  card(page).evaluate((el) => ({
    left: el.querySelector("[data-left]")!.textContent,
    waits: "waits" in (el as HTMLElement).dataset,
    flying: el.querySelectorAll(".flying-dollars").length,
    hidden: [...el.querySelectorAll("[data-fills], [data-amount], [data-done]")].filter(
      (part) => getComputedStyle(part).opacity !== "1",
    ).length,
  }));
const FINISHED = { left: "$0", waits: false, flying: 0, hidden: 0 };
const finished = (page: Page) => expect.poll(() => state(page), { timeout: 6000 }).toEqual(FINISHED);
const playing = (page: Page) => page.locator(".flying-dollars").first().waitFor({ state: "attached" });

test("every dollar gets a job, once a visit and with its button", async ({ page }) => {
  const errors: string[] = [];
  collectErrors(page, errors);
  await page.goto("/");
  const title = page.getByRole("heading", { level: 1 });
  const before = await title.boundingBox();
  await playing(page);
  await finished(page);
  expect(await title.boundingBox()).toEqual(before);

  await page.reload();
  await page.waitForTimeout(700);
  expect(await state(page)).toEqual(FINISHED);

  const again = page.getByRole("button", { name: "Play Again" });
  await again.click();
  await playing(page);
  await page.waitForTimeout(600);
  await again.click(); // halfway: from the start, not two at once
  await expect(page.locator(".flying-dollars")).toHaveCount(5);
  await finished(page);
  expect(errors).toEqual([]);
});

test("the jobs add up to the paycheque", async ({ page }) => {
  await page.goto("/");
  await finished(page);
  const amounts = await page.locator("[data-amount]").allInnerTexts();
  expect(amounts.map((a) => Number(a.replace(/[$,]/g, ""))).reduce((a, b) => a + b, 0)).toBe(4000);
  await expect(card(page)).toContainText("$4,000 Paycheque");
});

test("on a phone it waits with the whole paycheque until it's in sight", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  await page.waitForTimeout(3300); // longer than it waits for the page's code
  expect(await state(page)).toMatchObject({ left: "$4,000", waits: true, flying: 0 });
  await page.getByText("Every dollar has a job.").scrollIntoViewIfNeeded();
  await playing(page);
  await finished(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("the feature cards come in once they're in sight, with their text there all along", async ({ page }) => {
  await page.goto("/");
  const features = page.getByRole("region", { name: "Features" });
  await expect(features).toHaveAttribute("data-moves", "waiting");
  await expect(features.getByText("No bank linking in Canada?")).toHaveCSS("opacity", "1");
  await features.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(features).toHaveAttribute("data-moves", "on");
  await expect
    .poll(() => features.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length))
    .toBe(0);
  const lines = await features.evaluate((el) =>
    [...el.querySelectorAll(".drawn, .drawn *")].map((line) => [getComputedStyle(line).strokeDashoffset, getComputedStyle(line).opacity].join()),
  );
  expect(new Set(lines)).toEqual(new Set(["0px,1"]));
});

/** A page of its own, for what has to be set before it opens. */
async function other(browser: Browser, options: Parameters<Browser["newContext"]>[0]) {
  const context = await browser.newContext(options);
  return context.newPage();
}

test("nothing waits or moves with Reduce Motion, without scripts, or if they never come", async ({ browser, baseURL }) => {
  const still = await other(browser, { baseURL, reducedMotion: "reduce" });
  await still.goto("/");
  await still.waitForLoadState("networkidle");
  expect(await state(still)).toEqual(FINISHED);
  await expect(still.getByRole("button", { name: "Play Again" })).toHaveCount(0);
  await expect(still.getByRole("region", { name: "Features" })).not.toHaveAttribute("data-moves");
  expect(await still.evaluate(() => document.getAnimations().length)).toBe(0);

  const plain = await other(browser, { baseURL, javaScriptEnabled: false });
  await plain.goto("/");
  await expect(plain.locator("[data-left]")).toHaveText("$0");
  await expect(plain.getByText("Every dollar has a job.")).toHaveCSS("opacity", "1");

  const lost = await other(browser, { baseURL });
  await lost.route("**/_next/static/**/*.js", (route) => route.abort());
  await lost.goto("/");
  await finished(lost);
  await Promise.all([still, plain, lost].map((p) => p.context().close()));
});
