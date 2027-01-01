import type { Page } from "@playwright/test";
import { add, card, expect, reload, test } from "./support/fixtures";
import { seed } from "./support/backend";

const NOW = "2026-11-20T12:00:00-05:00";

async function upload(page: Page, name: string, text: string) {
  await add(page, "Import Transactions");
  await page.locator('input[type="file"]').setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
}
const review = (page: Page) => page.locator("div.max-w-3xl");
const descriptions = (page: Page) =>
  review(page)
    .locator("tbody tr")
    .evaluateAll((rows) => rows.map((r) => (r.querySelectorAll("input")[2] as HTMLInputElement).value));

test("CSV with one amount column: credits are skipped, edits and removals count", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await upload(
    page,
    "bank.csv",
    "Date,Description,Amount\n2026-11-02,FRESHCO #3849 TORONTO ON,-82.17\n2026-11-03,PAYROLL DEPOSIT,2500.00\n2026-11-04,UBER TRIP,-14.20\n2026-11-05,MYSTERY,-3.00\n",
  );
  await expect(review(page).getByText("Credit / refund - skipped by default")).toHaveCount(1);
  await expect(review(page)).toContainText("3 selected · $99.37");
  await review(page).getByRole("button", { name: "Remove row" }).last().click();
  await review(page).locator("tbody tr").nth(2).locator('input[type="number"]').fill("15.00");
  await review(page).getByRole("button", { name: "Add 2 expenses" }).click();
  await reload(page);
  await expect(page.getByText("November 2026 · $97.17 across 2 expenses")).toBeVisible();
});

test("CSV with separate debit and credit columns", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await upload(
    page,
    "td.csv",
    "Date,Description,Debit,Credit,Balance\n11/02/2026,LOBLAWS,45.10,,1000\n11/03/2026,E-TRANSFER,,200.00,1200\n",
  );
  await expect(review(page)).toContainText("1 selected · $45.10");
  await review(page).getByRole("button", { name: "Add 1 expense" }).click();
  await reload(page);
  await expect(page.getByRole("row", { name: /Loblaws/i })).toContainText("11-02");
});

test("OFX and QIF files", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await upload(
    page,
    "bmo.ofx",
    "OFXHEADER:100\n<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261106120000<TRNAMT>-20.50<FITID>1<NAME>SHELL</STMTTRN></BANKTRANLIST></OFX>",
  );
  await review(page).getByRole("button", { name: "Add 1 expense" }).click();
  await upload(page, "amex.qif", "!Type:CCard\nD11/07/2026\nT-31.00\nPCINEPLEX\n^\n");
  await review(page).getByRole("button", { name: "Add 1 expense" }).click();
  await reload(page);
  await expect(card(page, /^One-Time/)).toContainText("$51.50");
  await expect(page.getByRole("row", { name: /Shell/i })).toContainText("11-06");
  await expect(page.getByRole("row", { name: /Cineplex/i })).toContainText("11-07");
});

test("past expenses teach the category", async ({ open, page, user }) => {
  await seed.expenses(user, [{ date: "2026-10-02", description: "Zorblax", amount: 9, category: "Fitness & Health" }]);
  await open("/expenses", { now: NOW });
  await upload(page, "x.csv", "Date,Description,Amount\n2026-11-02,ZORBLAX,-9.00\n");
  await expect(review(page).locator("tbody tr").first().locator("input").nth(3)).toHaveValue("Fitness & Health");
  expect(await descriptions(page)).toEqual(["Zorblax"]);
});

test("a new category on several imported rows is created once and keeps them all", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await upload(page, "x.csv", "Date,Description,Amount\n2026-11-02,AAA,-1.00\n2026-11-03,BBB,-2.00\n2026-11-04,CCC,-3.00\n");
  for (let i = 0; i < 3; i++) await review(page).locator("tbody tr").nth(i).locator("input").nth(3).fill("Hobbies");
  await review(page).getByRole("button", { name: "Add 3 expenses" }).click();
  await reload(page);
  await expect(page.getByText("November 2026 · $6.00 across 3 expenses")).toBeVisible();
});

test("files that can't be used say so", async ({ open, page }) => {
  await open("/expenses", { now: NOW });
  await upload(page, "empty.ofx", "OFXHEADER:100\n<OFX></OFX>");
  await expect(page.getByText("No transactions found in that file.")).toBeVisible();
});

test("importing the same file again flags every row, and adds nothing by default", async ({ open, page }) => {
  const file = "Date,Description,Amount\n2026-11-02,FRESHCO #3849,-82.17\n2026-11-04,UBER TRIP,-14.20\n2026-11-04,UBER TRIP,-14.20\n";
  await open("/expenses", { now: NOW });
  await upload(page, "bank.csv", file);
  await expect(review(page)).toContainText("3 selected");
  await expect(review(page).getByText("Already in your book")).toHaveCount(0);
  await review(page).getByRole("button", { name: "Add 3 expenses" }).click();

  await reload(page);
  await upload(page, "bank.csv", file);
  await expect(review(page).getByText("Already in your book")).toHaveCount(3);
  await expect(review(page)).toContainText("0 selected · $0.00");
  await expect(review(page).getByRole("button", { name: "Add 0 expenses" })).toBeDisabled();
  // Still there to add if it really is another one.
  await review(page).getByRole("checkbox").first().check();
  await expect(review(page)).toContainText("1 selected · $82.17");
});

test("a match on date and amount alone is only pointed out, and editing a row updates it", async ({ open, page, user }) => {
  await seed.expenses(user, [{ date: "2026-11-04", description: "Airport cab", amount: 14.2 }]);
  await seed.recurringExpense(user, { label: "Rent", amount: 1200, from: "2026-10", day: 1 });
  await seed.plan(user, {
    name: "Japan",
    items: [{ label: "Flights", amount: 900 }],
    payments: [{ date: "2026-11-10", amount: 300 }],
  });
  await open("/expenses", { now: NOW });
  await upload(
    page,
    "bank.csv",
    "Date,Description,Amount\n2026-11-01,RENT,-1200.00\n2026-11-04,UBER TRIP,-14.20\n2026-11-10,AIR CANADA,-300.00\n2026-11-04,REFUND,14.20\n",
  );
  const row = (n: number) => review(page).locator("tbody tr").nth(n);
  await expect(row(0)).toContainText("Already in your book");
  await expect(row(0).getByRole("checkbox")).not.toBeChecked();
  await expect(row(1)).toContainText("Same date and amount as Airport cab");
  await expect(row(2)).toContainText("Same date and amount as Japan");
  await expect(row(3)).not.toContainText("Same date");
  await expect(review(page)).toContainText("2 selected · $314.20");
  await row(1).locator('input[type="number"]').fill("15.00");
  await expect(row(1)).not.toContainText("Same date");
});
