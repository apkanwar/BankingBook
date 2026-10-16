import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseScreenshotLines,
  findScreenshotDate,
  dedupeScreenshotTxns,
  type OcrLine,
} from "./screenshot-import";

// 2026-10-16 is a Friday.
const today = "2026-10-16";

/** Build OCR lines from a grid: each entry is [row, x, text]; rows are 40px apart. */
function screen(cells: [number, number, string, number?][]): OcrLine[] {
  return cells.map(([row, x, text, h = 24]) => ({
    text,
    x,
    y: 200 + row * 40,
    width: text.length * 10,
    height: h,
  }));
}

test("dates: relative, weekday, month names and numeric", () => {
  assert.equal(findScreenshotDate("Today", today)?.date, "2026-10-16");
  assert.equal(findScreenshotDate("Yesterday", today)?.date, "2026-10-15");
  assert.equal(findScreenshotDate("3 hours ago", today)?.date, "2026-10-16");
  assert.equal(findScreenshotDate("Tuesday", today)?.date, "2026-10-13");
  assert.equal(findScreenshotDate("Friday", today)?.date, "2026-10-09"); // a week ago
  assert.equal(findScreenshotDate("Oct 12", today)?.date, "2026-10-12");
  assert.equal(findScreenshotDate("December 3", today)?.date, "2025-12-03"); // not in the future
  assert.equal(findScreenshotDate("12 Sep 2026", today)?.date, "2026-09-12");
  assert.equal(findScreenshotDate("10/02/2026", today)?.date, "2026-10-02");
  assert.equal(findScreenshotDate("2026-10-01", today)?.date, "2026-10-01");
  // Words that merely start like a month or weekday aren't dates.
  assert.equal(findScreenshotDate("Market 12", today), null);
  assert.equal(findScreenshotDate("Monkey Bar", today), null);
});

test("Apple Wallet: unsigned amounts, location and date under each row", () => {
  const lines = screen([
    [-4, 20, "9:41"],
    [-4, 300, "87%"],
    [0, 20, "Latest Transactions"],
    [1, 20, "Starbucks"],
    [1, 300, "$5.45"],
    [2, 20, "Toronto, ON"],
    [3, 20, "Yesterday"],
    [4, 20, "Uber Eats"],
    [4, 300, "$23.10"],
    [5, 20, "Apple Pay"],
    [6, 20, "Tuesday"],
    [7, 20, "Amazon Refund"],
    [7, 300, "$12.00"],
    [8, 20, "Oct 9"],
  ]);
  assert.deepEqual(parseScreenshotLines(lines, { today, imageHeight: 2000 }), [
    { date: "2026-10-15", description: "Starbucks", amount: -5.45 },
    { date: "2026-10-13", description: "Uber Eats", amount: -23.1 },
    { date: "2026-10-09", description: "Amazon Refund", amount: 12 },
  ]);
});

test("Google Wallet: date and merchant on one line, plus sign for money in", () => {
  const lines = screen([
    [0, 20, "Tim Hortons"],
    [0, 300, "$3.25"],
    [1, 20, "Oct 14 · Visa ••1234"],
    [2, 20, "Interac e-Transfer"],
    [2, 300, "+$50.00"],
    [3, 20, "Oct 13"],
  ]);
  assert.deepEqual(parseScreenshotLines(lines, { today }), [
    { date: "2026-10-14", description: "Tim Hortons", amount: -3.25 },
    { date: "2026-10-13", description: "Interac e-Transfer", amount: 50 },
  ]);
});

test("bank app: date headers, signed amounts and a running balance column", () => {
  const lines = screen([
    [-1, 20, "Available balance"],
    [0, 20, "$1,840.22", 36],
    [1, 20, "October 15, 2026"],
    [2, 20, "COSTCO WHOLESALE #255"],
    [2, 220, "-$142.87"],
    [2, 320, "$1,840.22"],
    [3, 20, "PAYROLL DEPOSIT"],
    [3, 220, "$2,250.00"],
    [3, 320, "$1,983.09"],
    [4, 20, "Oct 14"],
    [5, 20, "NETFLIX.COM"],
    [5, 220, "-$16.99"],
  ]);
  assert.deepEqual(parseScreenshotLines(lines, { today }), [
    { date: "2026-10-15", description: "COSTCO WHOLESALE #255", amount: -142.87 },
    { date: "2026-10-15", description: "PAYROLL DEPOSIT", amount: 2250 },
    { date: "2026-10-14", description: "NETFLIX.COM", amount: -16.99 },
  ]);
});

test("lines OCR'd at slightly different heights still join into one row", () => {
  const lines: OcrLine[] = [
    { text: "Shell", x: 20, y: 300, width: 60, height: 30 },
    { text: "$61.02", x: 300, y: 306, width: 70, height: 24 },
    { text: "Yesterday", x: 20, y: 340, width: 90, height: 20 },
  ];
  assert.deepEqual(parseScreenshotLines(lines, { today }), [
    { date: "2026-10-15", description: "Shell", amount: -61.02 },
  ]);
});

test("a screen with no transactions gives nothing", () => {
  const lines = screen([
    [0, 20, "9:41"],
    [1, 20, "Settings"],
    [2, 20, "Daily Cash 2%"],
    [3, 20, "Card Balance"],
    [3, 300, "$420.00"],
  ]);
  assert.deepEqual(parseScreenshotLines(lines, { today }), []);
});

test("dedupe drops repeats from overlapping screenshots", () => {
  const a = { date: "2026-10-15", description: "Shell", amount: -61.02 };
  const b = { date: "2026-10-14", description: "Shell", amount: -61.02 };
  assert.deepEqual(dedupeScreenshotTxns([a, b, { ...a, description: "SHELL" }]), [a, b]);
});
