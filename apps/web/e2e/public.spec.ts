import { collectErrors, expect, ready, signInContext, test } from "./support/fixtures";

test.describe("signed out", () => {
  for (const [path, heading] of [
    ["/", "Tell every dollar where to go."],
    ["/privacy-policy", "Privacy Policy"],
    ["/terms", "Terms of Service"],
    ["/delete-account", /Delete/],
  ] as const) {
    test(`${path} loads without errors`, async ({ page }) => {
      const errors: string[] = [];
      collectErrors(page, errors);
      const res = await page.goto(path);
      expect(res!.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: heading }).first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });
  }

  test("/login loads without errors", async ({ page }) => {
    const errors: string[] = [];
    collectErrors(page, errors);
    await page.goto("/login");
    await expect(page.getByText("Sign in to plan every dollar.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });

  test("search engine and share files are public", async ({ request }) => {
    for (const path of ["/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/opengraph-image", "/twitter-image"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(200);
    }
    expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /dashboard");
  });

  for (const path of ["/dashboard", "/income", "/expenses", "/plans", "/investments", "/yearly", "/profile"])
    test(`${path} asks you to sign in`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    });

  for (const [button, provider] of [
    ["Continue with Google", "google"],
    ["Continue with Apple", "apple"],
  ] as const)
    test(`${button} starts that sign-in and comes back here`, async ({ page }) => {
      let asked: URL | null = null;
      await page.route("**/auth/v1/authorize*", (route) => {
        asked = new URL(route.request().url());
        return route.fulfill({ status: 200, body: "provider" });
      });
      await page.goto("/login");
      await page.getByRole("button", { name: button }).click();
      await expect.poll(() => asked?.searchParams.get("provider")).toBe(provider);
      expect(asked!.searchParams.get("redirect_to")).toContain("/auth/callback");
    });

  test("a bad sign-in link lands on the login page", async ({ page }) => {
    await page.goto("/auth/callback?code=nope&next=@evil.example");
    await expect(page).toHaveURL(/\/login\?error=auth/);
    expect(new URL(page.url()).hostname).toBe("localhost");
  });

  test("the landing page links to the newest Android app and the App Store", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Download for Android" })).toHaveAttribute(
      "href",
      /releases\/latest\/download\/BankingBook\.apk$/,
    );
    await expect(page.getByRole("link", { name: "Download on the App Store" })).toHaveAttribute("href", /apps\.apple\.com/);
  });
});

test("signed in, the landing page opens the dashboard; signing out ends the session", async ({ page, context, user }) => {
  await signInContext(context, user);
  await page.goto("/");
  await page.getByRole("link", { name: /Test Person/ }).click();
  await ready(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/profile");
  await ready(page);
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).not.toHaveURL(/profile/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
