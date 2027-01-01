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

test("the feature cards act out their pictures once they're in sight, with their text there all along", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator("[data-card]");
  await expect(cards).toHaveCount(4);
  await expect(cards.first()).toHaveAttribute("data-moves", "waiting");
  await expect(page.getByText("No bank linking in Canada?")).toHaveCSS("opacity", "1");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  for (const card of await cards.all()) await expect(card).toHaveAttribute("data-moves", "on");
  const moving = () => cards.evaluateAll((all) => all.flatMap((el) => el.getAnimations({ subtree: true })).filter((a) => a.playState !== "finished").length);
  expect(await moving()).toBeGreaterThan(0);
  await expect.poll(moving, { timeout: 8000 }).toBe(0);
});

test("the hero fills the window, and the cards wait under it", async ({ page }) => {
  for (const height of [800, 1100, 1500]) {
    await page.setViewportSize({ width: 1280, height });
    await page.goto("/");
    const top = (await page.locator("[data-card]").first().boundingBox())!.y;
    expect(top, `${height} high`).toBeGreaterThanOrEqual(height);
    await expect(page.locator('[data-card][data-moves="waiting"]')).toHaveCount(4);
  }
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
  await expect(still.locator("[data-moves]")).toHaveCount(0);
  expect(await still.evaluate(() => document.getAnimations().length)).toBe(0);

  const plain = await other(browser, { baseURL, javaScriptEnabled: false });
  await plain.goto("/");
  await expect(plain.locator("[data-left]")).toHaveText("$0");
  await expect(plain.getByText("Every dollar has a job.")).toHaveCSS("opacity", "1");

  const lost = await other(browser, { baseURL });
  await lost.route("**/_next/static/**/*.js", (route) => route.abort());
  await lost.goto("/");
  await finished(lost);
  await expect(lost.locator("[data-moves]")).toHaveCount(0, { timeout: 6000 });
  await Promise.all([still, plain, lost].map((p) => p.context().close()));
});
