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

test("planTotals matches the Japan Trip table", () => {
  const t = planTotals([2252.92], [375.89]);
  assert.equal(t.totalCost, 2252.92);
  assert.equal(t.totalPaid, 375.89);
  assert.equal(t.totalRemaining, 1877.03);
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
