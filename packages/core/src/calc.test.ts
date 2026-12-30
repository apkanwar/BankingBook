import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary, planTotals, savingsRateInfo } from "./calc";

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

// November 2026: a 0% month over budget. The overage is covered from chequing
// (earlier months' savings), so the month shows $0 left and $0 saved, while
// the signed numbers still carry the hit into the year.
test("a 0% month over budget draws the overage from chequing", () => {
  const s = monthSummary({
    income: 4655.21,
    expenses: 4969.29,
    explicitSavings: 0,
    savingsPercent: 0,
  });
  assert.equal(s.spendableLeft, -314.08);
  assert.equal(s.actualSavings, -314.08);
  assert.equal(s.overBudgetBy, 314.08);
  assert.equal(s.fromChequing, 314.08);
  assert.equal(s.spendableShown, 0);
  assert.equal(s.savedShown, 0);
  assert.equal(s.savingsRate, -6.75);
});

test("an overage smaller than the month's target comes out of its own savings", () => {
  const s = monthSummary({
    income: 4000,
    expenses: 3800,
    explicitSavings: 400,
    savingsPercent: 10,
  });
  assert.equal(s.overBudgetBy, 200);
  assert.equal(s.fromChequing, 0);
  assert.equal(s.spendableShown, 0);
  assert.equal(s.savedShown, 200);
});

test("an on-track month shows its numbers unchanged", () => {
  const s = monthSummary({
    income: 4000,
    expenses: 1500,
    explicitSavings: 2000,
    savingsPercent: 50,
  });
  assert.equal(s.overBudgetBy, 0);
  assert.equal(s.fromChequing, 0);
  assert.equal(s.spendableShown, s.spendableLeft);
  assert.equal(s.savedShown, s.actualSavings);
});

test("recurring investments are set aside on top of the savings target", () => {
  const zero = monthSummary({ income: 7297.24, expenses: 4226.66, explicitSavings: 0, savingsPercent: 0, investments: 700 });
  assert.equal(zero.setAside, 700);
  assert.equal(zero.expenseBudget, 6597.24);
  assert.equal(zero.spendableLeft, 2370.58);
  assert.equal(zero.actualSavings, 3070.58); // income − expenses, unchanged
  const goal = monthSummary({ income: 1000, expenses: 0, explicitSavings: 300, savingsPercent: 30, investments: 100 });
  assert.equal(goal.setAside, 400);
  assert.equal(goal.expenseBudget, 600);
  assert.equal(goal.actualSavings, 1000);
});

test("savings rate info: splits the rate into the target's part and the invested part", () => {
  const fmt = (n: number) => `${n}%`;
  const month = { income: 4000, investments: 500, savingsRate: 41.9, targetPercent: 40 };
  assert.equal(
    savingsRateInfo(month, fmt),
    "The share of the month's income you didn't spend, including recurring investments from chequing.\n\n" +
      "Your 40% target doesn't count those investments: you saved 29.4% toward it and invested 12.5%.",
  );
  // Nothing invested (or no income to divide by): no split.
  const plain =
    "The share of the month's income you didn't spend, including recurring investments from chequing.\n\n" +
    "Your 40% target doesn't count those investments.";
  assert.equal(savingsRateInfo({ ...month, investments: 0 }, fmt), plain);
  assert.equal(savingsRateInfo({ ...month, income: 0, savingsRate: 0 }, fmt), plain);
  assert.equal(
    savingsRateInfo(null, fmt),
    "The share of the year's income you didn't spend, including recurring investments from chequing.",
  );
});
