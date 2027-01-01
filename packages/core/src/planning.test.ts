import { test } from "node:test";
import assert from "node:assert/strict";
import {
  achievableYearPercent,
  commitmentsForMonth,
  expectedDiscretionarySpend,
  fitInstallments,
  lockedInSavingsPercent,
  savingsCatchUp,
  selectHistoryWindow,
  splitInstallments,
  spreadOverMonths,
  trailingBaseline,
  type MonthSpend,
} from "./planning";

test("trailingBaseline trims the single highest month at ≥4 observations", () => {
  // One-off $2,000 vet bill must not become next month's budget.
  const b = trailingBaseline([300, 320, 2000, 280]);
  assert.equal(b.amount, 300);
  assert.equal(b.sufficient, true);
});

test("trailingBaseline with <2 observations is insufficient", () => {
  assert.equal(trailingBaseline([500]).sufficient, false);
  assert.equal(trailingBaseline([]).sufficient, false);
});

test("selectHistoryWindow skips empty months and stays before target", () => {
  const mk = (month: string, hasActivity: boolean): MonthSpend => ({
    month,
    byCategory: hasActivity ? { Food: 100 } : {},
    hasActivity,
  });
  const w = selectHistoryWindow(
    [mk("2026-01", true), mk("2026-02", false), mk("2026-03", true),
     mk("2026-04", true), mk("2026-05", true)],
    "2026-05",
    3,
  );
  assert.deepEqual(w.map((m) => m.month), ["2026-01", "2026-03", "2026-04"]);
});

test("plan payoffs split pro-rata across item categories", () => {
  const c = commitmentsForMonth(
    [{ category: "Bills", amount: 120 }],
    [{
      amount: 300,
      planCategory: "Travel",
      items: [
        { category: "Travel", amount: 750 },
        { category: "Food", amount: 250 },
      ],
    }],
  );
  assert.equal(c["Bills"], 120);
  assert.equal(c["Travel"], 225);
  assert.equal(c["Food"], 75);
});

test("payoff with no priced items books to the plan category", () => {
  const c = commitmentsForMonth([], [
    { amount: 200, planCategory: "Shopping", items: [] },
  ]);
  assert.equal(c["Shopping"], 200);
});

test("catch-up matches the 50%-goal / 25%-January worked example", () => {
  // $5k/mo income, 50% yearly goal; January saved only $1,250 (25%).
  const remaining = Array.from({ length: 11 }, (_, i) => ({
    month: `2026-${String(i + 2).padStart(2, "0")}`,
    projectedIncome: 5000,
    committed: 0,
  }));
  const r = savingsCatchUp(
    50,
    [{ month: "2026-01", income: 5000, actualSavings: 1250 }],
    remaining,
  );
  assert.equal(r.yearIncome, 60000);
  assert.equal(r.requiredYearSavings, 30000);
  // $1,250 of $60,000 → 2% of the year is already locked in.
  assert.equal(lockedInSavingsPercent(r), 2);
  assert.equal(r.requiredToDate, 2500); // Jan only — behind pace by $1,250
  assert.equal(r.savedSoFar, 1250);
  // shortfall 28,750 over 55,000 remaining income → 52.27%, up to the next
  // 5-point step the savings controls actually offer
  assert.equal(r.perMonth[0]?.suggestedPercent, 55);
  assert.equal(r.perMonth[0]?.exactPercent, 52.27);
  // Nothing hit a ceiling, so nothing is unrecoverable.
  assert.equal(r.unrecoverable, 0);
  assert.equal(r.perMonth[0]?.atCeiling, false);
});

test("suggested rates always land on the 5% step", () => {
  const r = savingsCatchUp(
    37,
    [{ month: "2026-01", income: 5200, actualSavings: 40 }],
    [
      { month: "2026-02", projectedIncome: 5200, committed: 1234.56 },
      { month: "2026-03", projectedIncome: 3100, committed: 987.65 },
      { month: "2026-04", projectedIncome: 4444, committed: 0 },
    ],
  );
  for (const m of r.perMonth) {
    assert.equal(m.suggestedPercent % 5, 0, `${m.month} is off the step`);
    assert.ok(m.suggestedPercent >= 0);
  }
});

test("rounding up never breaches a month's own ceiling", () => {
  // ceiling (1 − 3900/4000) = 2.5% → down to 0, never up to 5.
  const r = savingsCatchUp(
    50,
    [{ month: "2026-01", income: 4000, actualSavings: 0 }],
    [
      { month: "2026-02", projectedIncome: 4000, committed: 3900 },
      { month: "2026-03", projectedIncome: 4000, committed: 0 },
    ],
    90,
  );
  assert.equal(r.perMonth[0]?.suggestedPercent, 0);
  assert.equal(r.perMonth[0]?.atCeiling, true);
});

test("a fully-spent month is flagged atCeiling, not treated as easing off", () => {
  // February's income is entirely spoken for: it can save nothing, and the
  // whole catch-up has to land on March.
  const r = savingsCatchUp(
    50,
    [{ month: "2026-01", income: 4000, actualSavings: 0 }],
    [
      { month: "2026-02", projectedIncome: 4000, committed: 4000 },
      { month: "2026-03", projectedIncome: 4000, committed: 0 },
    ],
    90,
  );
  assert.equal(r.perMonth[0]?.suggestedPercent, 0);
  assert.equal(r.perMonth[0]?.atCeiling, true);
  assert.equal(r.perMonth[1]?.suggestedPercent, 90);
  assert.equal(r.perMonth[1]?.atCeiling, true);
});

test("months at their committed ceiling push residual onto months with room", () => {
  const r = savingsCatchUp(
    50,
    [{ month: "2026-01", income: 4000, actualSavings: 0 }],
    [
      // ceiling (1 − 3600/4000) = 10%
      { month: "2026-02", projectedIncome: 4000, committed: 3600 },
      { month: "2026-03", projectedIncome: 4000, committed: 0 },
    ],
    90,
  );
  // required 6000; Feb caps at 10% ($400), Mar must cover $5,600 → capped at 90%
  assert.equal(r.perMonth[0]?.suggestedPercent, 10);
  assert.equal(r.perMonth[1]?.suggestedPercent, 90);
  assert.equal(r.unrecoverable, 2000); // 6000 − 400 − 3600
  // Both are held back by their own commitments, not by the goal being met.
  assert.equal(r.perMonth[0]?.atCeiling, true);
  assert.equal(r.perMonth[1]?.atCeiling, true);
});

test("being ahead of goal suggests 0%, not negative", () => {
  const r = savingsCatchUp(
    50,
    [{ month: "2026-01", income: 5000, actualSavings: 5000 }],
    [{ month: "2026-02", projectedIncome: 5000, committed: 0 }],
  );
  assert.equal(r.perMonth[0]?.suggestedPercent, 0);
  // 0% because there is nothing left to catch up, not because the month is
  // pinned — the UI reads this as "ease off", not "spent out".
  assert.equal(r.perMonth[0]?.atCeiling, false);
});

test("splitInstallments sums to the total to the cent", () => {
  const parts = splitInstallments(1000, 3);
  assert.deepEqual(parts, [333.33, 333.33, 333.34]);
  assert.equal(Math.round(parts.reduce((s, p) => s + p, 0) * 100) / 100, 1000);
  assert.deepEqual(splitInstallments(2400.06, 6), [400.01, 400.01, 400.01, 400.01, 400.01, 400.01]);
  assert.deepEqual(splitInstallments(0, 5), []);
  assert.deepEqual(splitInstallments(100, 0), []);
});

test("fitInstallments levels across months without exceeding any capacity", () => {
  // A tight first month keeps only its capacity; the rest levels out.
  const r = fitInstallments(1000, [200, 600, 600]);
  assert.deepEqual(r.parts, [200, 400, 400]);
  assert.equal(r.unallocated, 0);
});

test("fitInstallments reports what no month can absorb", () => {
  const r = fitInstallments(1000, [100, 200]);
  assert.deepEqual(r.parts, [100, 200]);
  assert.equal(r.unallocated, 700);
});

test("fitInstallments allocated parts sum to the cent", () => {
  const r = fitInstallments(100.01, [1000, 1000, 1000]);
  assert.equal(
    Math.round(r.parts.reduce((s, p) => s + p, 0) * 100) / 100,
    100.01,
  );
  assert.equal(r.unallocated, 0);
});

test("spreadOverMonths always allocates the full balance", () => {
  // Weighted toward the roomy months, but nothing is left behind.
  const r = spreadOverMonths(1000, [200, 600, 600]);
  assert.equal(Math.round(r.reduce((s, p) => s + p, 0) * 100) / 100, 1000);
  assert.ok(r[0]! < r[1]!, "the tight month takes less");
});

test("spreadOverMonths skips a month that's already over budget", () => {
  // August: no comfortable room AND no headroom (already overspent, and the
  // month isn't over). It must get nothing — the whole balance shifts later.
  const r = spreadOverMonths(1531.02, [0, 0, 0, 0, 0], [0, 400, 400, 400, 400]);
  assert.equal(r[0], 0);
  assert.equal(Math.round(r.reduce((s, p) => s + p, 0) * 100) / 100, 1531.02);
  assert.ok(r.slice(1).every((p) => p > 0), "later months absorb it");
});

test("spreadOverMonths falls back to an even split only when nothing has room", () => {
  const r = spreadOverMonths(1531.02, [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]);
  assert.equal(Math.round(r.reduce((s, p) => s + p, 0) * 100) / 100, 1531.02);
  assert.deepEqual(r, [306.2, 306.2, 306.2, 306.2, 306.22]);
});

test("overflow from a shared pool splits by the months' own room, not what other plans took", () => {
  // Two Auto-Plan plans fitted in turn against one pool (as the stores do).
  // Nov has $500 of room, Dec $300. Plan A takes $300 from each, so Plan B
  // sees Nov $200 / Dec $0 — Dec is merely FULL, not over budget on its own.
  const original = [500, 300];
  const eligible = original.map((h) => h > 0);
  const pool = [...original];
  const run = (balance: number, withEligible: boolean) => {
    const parts = spreadOverMonths(
      balance,
      [0, 0],
      [...pool],
      withEligible ? eligible : undefined,
    );
    parts.forEach((p, i) => (pool[i] = Math.max(0, pool[i]! - p)));
    return parts;
  };
  assert.deepEqual(run(600, true), [300, 300]);
  // Plan B: $200 fits Nov, the $800 that fits nowhere splits across both.
  assert.deepEqual(run(1000, true), [600, 400]);

  // Without the original eligibility the whole overflow piled onto Nov.
  pool.splice(0, 2, ...original);
  run(600, false);
  assert.deepEqual(run(1000, false), [1000, 0]);
});

test("achievableYearPercent counts overspent months against the year", () => {
  const completed = [{ month: "2026-10", income: 10000, actualSavings: 2000 }];
  const remaining = [
    { month: "2026-11", projectedIncome: 5000, committed: 5314.08 },
    { month: "2026-12", projectedIncome: 5000, committed: 5314.08 },
  ];
  const r = achievableYearPercent(completed, remaining);
  // (2000 − 628.16) / 20000 = 6.86% → 6
  assert.equal(r.percent, 6);
  assert.equal(r.drawdown, 628.16);
  assert.deepEqual(r.overspentMonths, ["2026-11", "2026-12"]);
  // Completed months saved 2000 of 10000.
  assert.equal(r.pacePercent, 20);
});

test("achievableYearPercent caps a roomy month at the catch-up maximum", () => {
  const r = achievableYearPercent(
    [],
    [{ month: "2026-12", projectedIncome: 1000, committed: 0 }],
  );
  assert.equal(r.percent, 90);
  assert.equal(r.drawdown, 0);
  assert.deepEqual(r.overspentMonths, []);
  assert.equal(r.pacePercent, null, "no completed months, no pace yet");
});

test("expectedDiscretionarySpend sums baseline above committed, per category", () => {
  const mk = (month: string, byCategory: Record<string, number>): MonthSpend => ({
    month,
    byCategory,
    hasActivity: true,
  });
  const history = [
    mk("2026-01", { Food: 400, Bills: 100 }),
    mk("2026-02", { Food: 600, Bills: 100 }),
    mk("2026-03", { Food: 500, Bills: 100, Travel: 900 }),
  ];
  // Food: baseline 500, nothing committed → 500.
  // Bills: baseline 100, but a 150 recurring bill already covers it → 0.
  // Travel: one big month among three (two genuine zeros) → mean 300.
  const spend = expectedDiscretionarySpend({
    targetMonth: "2026-04",
    history,
    recurring: [{ category: "Bills", amount: 150 }],
    planPayoffs: [],
  });
  assert.equal(spend, 500 + 0 + 300);
});

test("expectedDiscretionarySpend needs two months of history", () => {
  const spend = expectedDiscretionarySpend({
    targetMonth: "2026-02",
    history: [{ month: "2026-01", byCategory: { Food: 400 }, hasActivity: true }],
    recurring: [],
    planPayoffs: [],
  });
  assert.equal(spend, 0);
});

test("catch-up counts the remaining months' recurring investments as saved", () => {
  // Eleven months at 29.95%; December needs 30.55% in total for a 30% year.
  const completed = Array.from({ length: 11 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    income: 4000,
    actualSavings: 1198,
  }));
  const december = (investments?: number) =>
    savingsCatchUp(30, completed, [{ month: "2026-12", projectedIncome: 4000, committed: 2000, investments }]);
  assert.equal(december().perMonth[0]!.suggestedPercent, 35);
  // 5.1% invested leaves 25.45% for the savings rate.
  assert.equal(december(204).perMonth[0]!.suggestedPercent, 30);
  // Investments alone cover it.
  assert.equal(december(1300).perMonth[0]!.suggestedPercent, 0);
});

test("catch-up: investments take up a month's room", () => {
  const completed = [{ month: "2026-11", income: 4000, actualSavings: 0 }];
  const r = savingsCatchUp(50, completed, [
    { month: "2026-12", projectedIncome: 4000, committed: 2000, investments: 800 },
  ]);
  // $2,000 left after bills, $800 of it invested: 30% is the most to ask for.
  assert.equal(r.perMonth[0]!.suggestedPercent, 30);
  assert.equal(r.perMonth[0]!.atCeiling, true);
  assert.equal(r.unrecoverable, 2000); // 4,000 needed - 800 invested - 1,200
});

test("catch-up: investments an over-budget month can't afford don't count as saved", () => {
  const r = savingsCatchUp(20, [], [
    { month: "2026-11", projectedIncome: 1000, committed: 1200, investments: 300 },
    { month: "2026-12", projectedIncome: 1000, committed: 0 },
  ]);
  assert.equal(r.perMonth[0]!.suggestedPercent, 0);
  assert.equal(r.perMonth[1]!.suggestedPercent, 40); // all $400, not $100
});

test("catch-up: cent rounding doesn't push a rate up a whole step", () => {
  // 30% of this income isn't a whole number of cents.
  const months = ["2026-11", "2026-12"].map((month) => ({ month, projectedIncome: 3333.35, committed: 0 }));
  const r = savingsCatchUp(30, [], months);
  assert.deepEqual(r.perMonth.map((m) => m.suggestedPercent), [30, 30]);
});

test("catch-up: what a full month can't take goes to one with room", () => {
  // November can save 27% at most, so 25%; December makes up the other 2%.
  const r = savingsCatchUp(
    30,
    [{ month: "2026-10", income: 4000, actualSavings: 1080 }],
    [
      { month: "2026-11", projectedIncome: 4000, committed: 2920 },
      { month: "2026-12", projectedIncome: 4000, committed: 0 },
    ],
  );
  // 3,600 needed - 1,080 saved - 1,080 in November = 1,440 in December: 36%.
  assert.deepEqual(r.perMonth.map((m) => m.exactPercent), [27, 36]);
  assert.deepEqual(r.perMonth.map((m) => m.suggestedPercent), [25, 40]);
});

test("catch-up: following the suggestion reaches the goal, whatever the year looks like", () => {
  let seed = 7;
  const random = (max: number) => {
    seed = (seed * 48271) % 2147483647;
    return Math.round((seed / 2147483647) * max * 100) / 100;
  };
  let reachable = 0;
  for (let i = 0; i < 3000; i++) {
    const done = Math.floor(random(11));
    const income = () => 1500 + random(6000);
    const completed = Array.from({ length: done }, (_, m) => ({
      month: `2026-${String(m + 1).padStart(2, "0")}`,
      income: income(),
      actualSavings: random(2500) - 400,
    }));
    const remaining = Array.from({ length: 12 - done }, (_, m) => ({
      month: `2026-${String(done + m + 1).padStart(2, "0")}`,
      projectedIncome: income(),
      committed: random(5000),
      investments: i % 3 === 0 ? random(600) : 0,
    }));
    const goal = Math.round(random(60));
    const r = savingsCatchUp(goal, completed, remaining);
    let saved = completed.reduce((s, m) => s + m.actualSavings, 0);
    let room = 0;
    remaining.forEach((m, n) => {
      const { suggestedPercent } = r.perMonth[n]!;
      assert.equal(suggestedPercent % 5, 0);
      const invested = Math.min(m.investments, Math.max(0, m.projectedIncome - m.committed));
      const asked = (m.projectedIncome * suggestedPercent) / 100;
      if (suggestedPercent > 0)
        assert.ok(asked + m.committed + m.investments <= m.projectedIncome + 0.01, "more than the month has");
      saved += asked + invested;
      const most = Math.min(90, ((m.projectedIncome - m.committed - m.investments) / m.projectedIncome) * 100);
      if (suggestedPercent + 5 <= most) room++;
    });
    // Short of the goal only if no month could take another step.
    if (room > 0) {
      reachable++;
      assert.ok(saved >= r.requiredYearSavings - 1.5, `${saved} of ${r.requiredYearSavings}`);
    }
  }
  assert.ok(reachable > 1000);
});
