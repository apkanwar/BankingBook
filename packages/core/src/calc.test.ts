import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary, planTotals, categoryBreakdown } from "./calc";

// Reproduces the user's May 2026 spreadsheet exactly.
test("monthSummary matches the May sheet to the cent", () => {
  const s = monthSummary({
    income: 4505.15,
    expenses: 2252.58,
    explicitSavings: 2252.57,
    savingsPercent: 50,
  });
  assert.equal(s.expenseBudget, 2252.58);
  assert.equal(s.spendableLeft, 0);
  assert.equal(s.savingsRate, 50);
  assert.equal(s.onTrack, true);
});

test("underspending sweeps into savings and beats the target", () => {
  const s = monthSummary({
    income: 4000,
    expenses: 1500,
    explicitSavings: 2000,
    savingsPercent: 50,
  });
  assert.equal(s.expenseBudget, 2000);
  assert.equal(s.spendableLeft, 500);
  assert.equal(s.sweep, 500);
  assert.equal(s.actualSavings, 2500);
  assert.ok(s.savingsRate > 50);
});

// August 2026: $2,323.81 spent against a 55% target. The overage has to come
// out of the savings — reporting the full target here is what made the
// dashboard read "Saved $2,477.83 · 55%" beside "Over budget by $296.49".
test("an over-budget month saves income − expenses, not its target", () => {
  const s = monthSummary({
    income: 4505.15,
    expenses: 2323.81,
    explicitSavings: 2477.83,
    savingsPercent: 55,
  });
  assert.equal(s.expenseBudget, 2027.32);
  assert.equal(s.spendableLeft, -296.49);
  assert.equal(s.sweep, 0); // a sweep is a deposit; it never goes negative
  assert.equal(s.actualSavings, 2181.34); // 4505.15 − 2323.81
  assert.equal(s.savingsRate, 48.42);
  assert.equal(s.onTrack, false);
});

test("planTotals matches the Japan Trip table", () => {
  const t = planTotals([2252.92], [375.89]);
  assert.equal(t.totalCost, 2252.92);
  assert.equal(t.totalPaid, 375.89);
  assert.equal(t.totalRemaining, 1877.03);
});

// A raw JS sum of these is 676.5699999999999, which is < 676.57 — comparing
// an unrounded paid-to-date against a rounded totalCost left a fully-paid
// plan showing as unpaid. planTotals must round both sides identically.
test("planTotals settles exactly when payments match costs (float guard)", () => {
  const t = planTotals([357.0, 319.57], [357.0, 319.57]);
  assert.equal(t.totalCost, 676.57);
  assert.equal(t.totalPaid, 676.57);
  assert.equal(t.totalRemaining, 0);
  assert.ok(t.totalPaid >= t.totalCost, "paid must cover cost");
});

test("categoryBreakdown sums and ranks by share", () => {
  const slices = categoryBreakdown([
    { categoryId: "food", amount: 300 },
    { categoryId: "food", amount: 241.38 },
    { categoryId: "travel", amount: 732.89 },
  ]);
  assert.equal(slices[0]?.categoryId, "travel");
  assert.equal(slices[1]?.total, 541.38);
});
