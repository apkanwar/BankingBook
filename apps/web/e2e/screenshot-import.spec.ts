import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { add, expect, reload, test } from "./support/fixtures";

const require = createRequire(path.join(process.cwd(), "package.json"));
const pkgDir = (name: string) => path.dirname(require.resolve(`${name}/package.json`));

/** The text reader comes from a CDN in the browser; serve the same published
 *  files from node_modules, so the test needs no internet. */
const CDN: [RegExp, string][] = [
  [/\/npm\/tesseract\.js@v[^/]+\/(.+)$/, pkgDir("tesseract.js")],
  [/\/npm\/tesseract\.js-core@v[^/]+\/(.+)$/, pkgDir("tesseract.js-core")],
  [/\/npm\/@tesseract\.js-data\/eng\/(.+)$/, pkgDir("@tesseract.js-data/eng")],
];

const SCREEN = (dark: boolean) => `
  <body style="margin:0;width:390px;font:17px Arial;background:${dark ? "#000" : "#fff"};color:${dark ? "#fff" : "#111"}">
    <h2 style="padding:60px 20px 0">Transactions</h2>
    <div style="padding:14px 20px;font-weight:bold">November 4, 2026</div>
    ${[["FRESHCO", "$82.17"], ["SHELL CANADA", "$45.00"]]
      .map(([n, a]) => `<div style="display:flex;justify-content:space-between;padding:18px 20px"><span>${n}</span><span>${a}</span></div>`)
      .join("")}
    <div style="padding:14px 20px;font-weight:bold">November 3, 2026</div>
    <div style="display:flex;justify-content:space-between;padding:18px 20px"><span>NETFLIX</span><span>$20.99</span></div>
  </body>`;

for (const dark of [false, true])
  test(`a ${dark ? "dark" : "light"}-mode banking screenshot becomes expenses`, async ({ open, page, context }) => {
    await context.route("https://cdn.jsdelivr.net/**", async (route) => {
      const url = new URL(route.request().url()).pathname;
      for (const [pattern, dir] of CDN) {
        const m = pattern.exec(url);
        if (!m) continue;
        return route.fulfill({
          body: await readFile(path.join(dir, m[1]!)),
          contentType: url.endsWith(".js") ? "text/javascript" : "application/octet-stream",
          headers: { "access-control-allow-origin": "*" },
        });
      }
      return route.abort();
    });
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 390, height: 600 });
    await phone.setContent(SCREEN(dark));
    const shot = await phone.screenshot({ scale: "css" });
    await phone.close();

    await open("/expenses", { now: "2026-11-20T12:00:00-05:00" });
    await add(page, "Import Transactions");
    await page.locator('input[type="file"]').setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: shot });
    await expect(page.getByRole("button", { name: "Add 3 expenses" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Add 3 expenses" }).click();
    await reload(page);
    await expect(page.getByText("November 2026 · $148.16 across 3 expenses")).toBeVisible();
    await expect(page.getByRole("row", { name: /Netflix/i })).toContainText("11-03");
  });
