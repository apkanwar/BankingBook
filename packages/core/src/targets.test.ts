import { test } from "node:test";
import assert from "node:assert/strict";
import {
  commitmentsForMonth,
  DEFAULT_TARGET_SETTINGS,
  evaluateStreak,
  fitInstallments,
  nudgedTarget,
  reconcileTargets,
  savingsCatchUp,
  selectHistoryWindow,
  smartTargets,
  splitInstallments,
  spreadOverMonths,
  streakStats,
  trailingBaseline,
  type CategoryGoal,
  type MonthSpend,
} from "./targets";

const goal = (over: Partial<CategoryGoal> = {}): CategoryGoal => ({
  category: "Food",
  kind: "reduce",
  minRetainPercent: 60,
  baselineAmount: 600,
  baselineMonth: "2026-01",
  ...over,
});

/* ---------------- Step A ---------------- */

test("trailingBaseline trims the single highest month at ≥4 observations", () => {
  // One-off $2,000 vet bill must not become next month's budget.
  const b = trailingBaseline([300, 320, 2000, 280], "trimmed");
  assert.equal(b.amount, 300);
  assert.equal(b.sufficient, true);
});

test("trailingBaseline with <2 observations is insufficient", () => {
  assert.equal(trailingBaseline([500], "trimmed").sufficient, false);
  assert.equal(trailingBaseline([], "mean").sufficient, false);
});

test("median and mean methods", () => {
  assert.equal(trailingBaseline([100, 200, 900], "median").amount, 200);
  assert.equal(trailingBaseline([100, 200, 900], "mean").amount, 400);
});

test("selectHistoryWindow YTD takes the target month's calendar year", () => {
  const mk = (month: string): MonthSpend => ({
    month,
    byCategory: { Food: 100 },
    hasActivity: true,
  });
  const w = selectHistoryWindow(
    [mk("2025-11"), mk("2025-12"), mk("2026-01"), mk("2026-02"), mk("2026-03")],
    "2026-04",
    0, // WINDOW_YTD
  );
  assert.deepEqual(w.map((m) => m.month), ["2026-01", "2026-02", "2026-03"]);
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

/* ---------------- Step B ---------------- */

test("reduce goal nudges 8% off the baseline", () => {
  // baseline 600 → 552
  assert.equal(nudgedTarget(600, 0, goal(), 8), 552);
});

test("compounding-cut regression: 12 compliant months never fall below the ratchet floor", () => {
  // The user complies perfectly every month, so the moving baseline chases the
  // target downward. Without the snapshot anchor this compounds ~63%/year.
  const g = goal(); // snapshot baseline 600, retain 60% → floor 360
  let baseline = 600;
  for (let i = 0; i < 12; i++) {
    const target = nudgedTarget(baseline, 0, g, 8);
    assert.ok(target >= 360, `month ${i + 1}: ${target} fell below the 360 floor`);
    baseline = target; // full compliance: next baseline = last target
  }
  assert.equal(nudgedTarget(baseline, 0, g, 8), 360);
});

test("floor is the max of committed, hardFloor, and ratchet", () => {
  assert.equal(nudgedTarget(600, 580, goal(), 8), 580); // committed wins
  assert.equal(nudgedTarget(600, 0, goal({ hardFloor: 570 }), 8), 570);
});

test("hold goals and no goal keep the baseline (floored at committed)", () => {
  assert.equal(nudgedTarget(600, 0, goal({ kind: "hold" }), 8), 600);
  assert.equal(nudgedTarget(600, 650, undefined, 8), 650);
});

/* ---------------- Step C ---------------- */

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

/* ---------------- Step D ---------------- */

test("headroom becomes an unallocated buffer, never inflated targets", () => {
  const r = reconcileTargets(
    [
      { category: "Food", target: 500, committed: 0, hasGoal: true },
      { category: "Bills", target: 300, committed: 300, hasGoal: false },
    ],
    1000,
  );
  assert.equal(r.status, "fits");
  assert.equal(r.finalTargets["Food"], 500); // NOT inflated to absorb the 200
  assert.equal(r.unallocated, 200);
});

test("over-budget squeezes discretionary only, goal categories less", () => {
  const r = reconcileTargets(
    [
      { category: "Food", target: 500, committed: 100, hasGoal: true },
      { category: "Fun", target: 500, committed: 100, hasGoal: false },
    ],
    900, // need to cut 100 from 400+400 discretionary
  );
  assert.equal(r.status, "squeezed");
  // cuts split 1 : 1.5 → Food gives 40, Fun gives 60
  assert.equal(r.finalTargets["Food"], 460);
  assert.equal(r.finalTargets["Fun"], 440);
  // never below committed, and the squeezed total lands exactly on budget
  assert.equal(r.finalTargets["Food"]! + r.finalTargets["Fun"]!, 900);
});

test("squeeze never cuts below committed even when one entry caps out", () => {
  const r = reconcileTargets(
    [
      { category: "A", target: 110, committed: 100, hasGoal: false }, // disc 10
      { category: "B", target: 500, committed: 0, hasGoal: true },
    ],
    250, // need to cut 360; A's share exceeds its 10 of room
  );
  assert.equal(r.status, "squeezed");
  assert.equal(r.finalTargets["A"], 100); // capped at committed
  assert.equal(r.finalTargets["B"], 150); // absorbs the residual
  assert.equal(r.finalTargets["A"]! + r.finalTargets["B"]!, 250);
});

test("squeezed totals land on the budget to the cent (penny-drift regression)", () => {
  // Three equal thirds each round to 33.33 → naive sum 99.99, not 100.00.
  const r = reconcileTargets(
    [
      { category: "A", target: 40, committed: 0, hasGoal: false },
      { category: "B", target: 40, committed: 0, hasGoal: false },
      { category: "C", target: 40, committed: 0, hasGoal: false },
    ],
    100,
  );
  assert.equal(r.status, "squeezed");
  const total = Object.values(r.finalTargets).reduce((s, v) => s + v, 0);
  assert.equal(Math.round(total * 100) / 100, 100);
});

test("commitments beyond the budget report impossible with the shortfall", () => {
  const r = reconcileTargets(
    [{ category: "Bills", target: 900, committed: 900, hasGoal: false }],
    700,
  );
  assert.equal(r.status, "impossible");
  assert.equal(r.shortfall, 200);
  assert.equal(r.finalTargets["Bills"], 900); // floor at committed, room 0
});

/* ---------------- Step E ---------------- */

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
  assert.equal(r.requiredYearSavings, 30000);
  assert.equal(r.requiredToDate, 2500); // Jan only — behind pace by $1,250
  assert.equal(r.savedSoFar, 1250);
  // shortfall 28,750 over 55,000 remaining income → 52.27%, floored to the
  // 5-point step the savings controls actually offer
  assert.equal(r.perMonth[0]?.suggestedPercent, 50);
  // Nothing hit a ceiling, so nothing is unrecoverable — the ~$1,250 of slack
  // left by flooring is accepted, not reported as a lost cause.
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

test("flooring never breaches a month's own ceiling", () => {
  // ceiling (1 − 3900/4000) = 2.5% → floors to 0, never up to 5.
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

/* ---------------- Step F ---------------- */

test("streak counts consecutive met months and breaks on gaps", () => {
  assert.equal(
    evaluateStreak([
      { month: "2026-05", met: true },
      { month: "2026-04", met: true },
      { month: "2026-03", met: false },
    ]),
    2,
  );
  // a skipped month is not a win
  assert.equal(
    evaluateStreak([
      { month: "2026-05", met: true },
      { month: "2026-03", met: true },
    ]),
    1,
  );
  assert.equal(evaluateStreak([{ month: "2026-05", met: false }]), 0);
});

test("streakStats: current, best, and met counts with a gap", () => {
  const s = streakStats([
    { month: "2026-01", met: true },
    { month: "2026-02", met: true },
    { month: "2026-03", met: true },
    // 2026-04 missing — the gap breaks the run
    { month: "2026-05", met: true },
    { month: "2026-06", met: false },
    { month: "2026-07", met: true },
  ]);
  assert.equal(s.best, 3); // Jan–Mar
  assert.equal(s.current, 1); // Jul only (Jun missed)
  assert.equal(s.met, 5);
  assert.equal(s.total, 6);
});

test("streakStats on empty history is all zeros", () => {
  assert.deepEqual(streakStats([]), { current: 0, best: 0, met: 0, total: 0 });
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

/* ---------------- composed ---------------- */

test("smartTargets end-to-end: nudge, commitments, reconciliation", () => {
  const history: MonthSpend[] = [
    { month: "2026-05", byCategory: { Food: 600, Bills: 400 }, hasActivity: true },
    { month: "2026-06", byCategory: { Food: 620, Bills: 400 }, hasActivity: true },
    { month: "2026-07", byCategory: { Food: 580, Bills: 400 }, hasActivity: true },
  ];
  const r = smartTargets({
    targetMonth: "2026-08",
    history,
    recurring: [{ category: "Bills", amount: 400 }],
    planPayoffs: [],
    income: 4000,
    savingsPercent: 50,
    goals: [goal()],
    settings: DEFAULT_TARGET_SETTINGS,
  });
  assert.equal(r.expenseBudget, 2000);
  const food = r.targets.find((t) => t.category === "Food")!;
  const bills = r.targets.find((t) => t.category === "Bills")!;
  assert.equal(food.baseline, 600);
  assert.equal(food.finalTarget, 552); // 8% off 600, fits in budget
  assert.equal(food.room, 552);
  assert.equal(bills.committed, 400);
  assert.equal(bills.room, 0); // baseline = committed, nothing discretionary
  assert.equal(r.status, "fits");
  assert.equal(r.unallocated, 2000 - 552 - 400);
});

test("smartTargets marks new categories as learning", () => {
  const r = smartTargets({
    targetMonth: "2026-08",
    history: [
      { month: "2026-07", byCategory: { Food: 500 }, hasActivity: true },
    ],
    recurring: [],
    planPayoffs: [],
    income: 4000,
    savingsPercent: 50,
    goals: [],
    settings: DEFAULT_TARGET_SETTINGS,
  });
  const food = r.targets.find((t) => t.category === "Food")!;
  assert.equal(food.baseline, null);
  assert.equal(food.suggested, null);
});
