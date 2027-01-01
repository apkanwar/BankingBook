import { test } from "node:test";
import assert from "node:assert/strict";
import { savingsPlanAdvice, type SavingsPlanAdviceInput } from "./savings-plan";
import type { CatchUpResult } from "./planning";

const fmt = (n: number) => `$${n.toFixed(2)}`;

type Row = CatchUpResult["perMonth"][number];
type PlanOver = Partial<Omit<CatchUpResult, "perMonth">> & {
  perMonth?: (Omit<Row, "exactPercent"> & Partial<Row>)[];
};
/** Rows need exactly what they suggest unless they say otherwise. */
const plan = ({ perMonth, ...over }: PlanOver = {}): CatchUpResult => ({
  yearIncome: 48000,
  requiredYearSavings: 12000,
  requiredToDate: 9000,
  savedSoFar: 9000,
  unrecoverable: 0,
  perMonth: (
    perMonth ?? [
      { month: "2026-11", suggestedPercent: 30, atCeiling: false },
      { month: "2026-12", suggestedPercent: 30, atCeiling: false },
    ]
  ).map((m) => ({ exactPercent: m.suggestedPercent, ...m })),
  ...over,
});

const input = (over: Partial<SavingsPlanAdviceInput> = {}): SavingsPlanAdviceInput => ({
  catchUp: plan(),
  monthKey: "2026-11",
  currentPercent: 20,
  goalPercent: 25,
  monthIncome: 5000,
  fmt,
  ...over,
});

test("no plan, no row for the month, or a negligible change → no advice", () => {
  assert.equal(savingsPlanAdvice(input({ catchUp: null })), null);
  assert.equal(savingsPlanAdvice(input({ catchUp: plan({ perMonth: [] }) })), null);
  assert.equal(savingsPlanAdvice(input({ monthKey: "2026-10" })), null);
  assert.equal(savingsPlanAdvice(input({ currentPercent: 30 })), null);
});

test("no income this year → no advice, even though every month reads 0%", () => {
  const empty = plan({
    requiredYearSavings: 0,
    requiredToDate: 0,
    savedSoFar: 0,
    perMonth: [{ month: "2026-11", suggestedPercent: 0, atCeiling: false }],
  });
  assert.equal(savingsPlanAdvice(input({ catchUp: empty, currentPercent: 50 })), null);
});

test("behind pace asks for more and names the gap", () => {
  const a = savingsPlanAdvice(
    input({ catchUp: plan({ savedSoFar: 8000, unrecoverable: 50 }) }),
  )!;
  assert.equal(a.tone, "behind");
  assert.equal(a.suggestedPercent, 30);
  assert.match(a.body, /\$1000\.00 behind pace/);
  assert.match(a.body, /\$4000\.00 left to save/);
  assert.match(a.body, /\$50\.00 can't be recovered/);
});

test("behind pace but set above the needed rate says save less, not 'behind'", () => {
  // December overridden to 55% over a 30% goal: the catch-up needs only 35%.
  const a = savingsPlanAdvice(
    input({
      catchUp: plan({
        savedSoFar: 8000,
        perMonth: [{ month: "2026-12", suggestedPercent: 35, atCeiling: false }],
      }),
      monthKey: "2026-12",
      currentPercent: 55,
      goalPercent: 30,
    }),
  )!;
  assert.equal(a.tone, "behind");
  assert.equal(a.title, "You Can Save Less in December");
  assert.doesNotMatch(a.title, /Behind/);
  assert.match(a.body, /\$1000\.00 behind pace on your 30% yearly goal/);
  assert.match(a.body, /55% is more than you need/);
  assert.match(a.body, /freeing \$1000\.00 a month to spend/);
  assert.equal(a.action, "applyPlan");
});

test("not behind but under the needed rate is on-track advice", () => {
  const a = savingsPlanAdvice(input())!;
  assert.equal(a.tone, "onTrack");
  assert.match(a.body, /Saving 30% for the remaining months/);
});

test("ahead of pace eases off and says what it frees up", () => {
  const a = savingsPlanAdvice(
    input({
      catchUp: plan({
        perMonth: [{ month: "2026-11", suggestedPercent: 10, atCeiling: false }],
      }),
      currentPercent: 25,
    }),
  )!;
  assert.equal(a.tone, "ahead");
  assert.match(a.body, /freeing \$750\.00 a month/);
});

test("a month at its ceiling is capped, not ahead, and points at later months", () => {
  const a = savingsPlanAdvice(
    input({
      catchUp: plan({
        savedSoFar: 8000,
        perMonth: [
          { month: "2026-11", suggestedPercent: 5, atCeiling: true },
          { month: "2026-12", suggestedPercent: 45, atCeiling: false },
        ],
      }),
      currentPercent: 25,
    }),
  )!;
  assert.equal(a.tone, "capped");
  assert.match(a.title, /November/);
  assert.match(a.body, /45% from December/);
});

test("a capped final month says there's nowhere left to move the rest", () => {
  const a = savingsPlanAdvice(
    input({
      catchUp: plan({
        perMonth: [{ month: "2026-12", suggestedPercent: 0, atCeiling: true }],
      }),
      monthKey: "2026-12",
      currentPercent: 25,
    }),
  )!;
  assert.equal(a.tone, "capped");
  assert.match(a.body, /no months left/);
});

test("advice names its month", () => {
  assert.equal(savingsPlanAdvice(input())!.monthLabel, "November");
});

test("advice lists every remaining month with its own rates", () => {
  const a = savingsPlanAdvice(
    input({
      catchUp: plan({
        perMonth: [
          { month: "2026-11", suggestedPercent: 30, atCeiling: false },
          { month: "2026-12", suggestedPercent: 35, atCeiling: false },
        ],
      }),
      currentPercentFor: (mk) => (mk === "2026-12" ? 22 : 99),
    }),
  )!;
  assert.deepEqual(a.months, [
    { month: "2026-11", label: "November", currentPercent: 20, suggestedPercent: 30 },
    { month: "2026-12", label: "December", currentPercent: 22, suggestedPercent: 35 },
  ]);
});

test("the key is stable for the same recommendation and changes with it", () => {
  const a = savingsPlanAdvice(input())!;
  const b = savingsPlanAdvice(input())!;
  const c = savingsPlanAdvice(input({ currentPercent: 15 }))!;
  assert.equal(a.key, b.key);
  assert.notEqual(a.key, c.key);
});

test("a goal the year can no longer reach suggests lowering the goal", () => {
  const a = savingsPlanAdvice(
    input({
      reach: { percent: 6, drawdown: 628.16, overspentMonths: ["2026-11", "2026-12"], pacePercent: 6 },
    }),
  )!;
  assert.equal(a.tone, "goalOutOfReach");
  assert.equal(a.action, "changeGoal");
  assert.equal(a.suggestedGoalPercent, 6);
  assert.equal(a.title, "Your 2026 Savings Goal Is Out of Reach");
  assert.match(a.body, /November and December are over budget by \$628\.16/);
  assert.match(a.body, /from 25% to 6%/);
  assert.deepEqual(a.months, []);
});

test("out of reach wins even when the month's rate already matches the plan", () => {
  const a = savingsPlanAdvice(
    input({
      currentPercent: 30,
      reach: { percent: 10, drawdown: 0, overspentMonths: [], pacePercent: 12 },
    }),
  )!;
  assert.equal(a.tone, "goalOutOfReach");
  assert.doesNotMatch(a.body, /chequing/);
});

test("a reachable goal keeps the usual catch-up advice", () => {
  const a = savingsPlanAdvice(
    input({ reach: { percent: 25, drawdown: 0, overspentMonths: [], pacePercent: 26 } }),
  )!;
  assert.equal(a.action, "applyPlan");
  assert.notEqual(a.tone, "goalOutOfReach");
});

const reachAt = (pacePercent: number | null, percent = 90) => ({
  percent,
  drawdown: 0,
  overspentMonths: [],
  pacePercent,
});

test("saving 5+ points above the goal suggests raising it to the pace", () => {
  const a = savingsPlanAdvice(input({ goalPercent: 25, reach: reachAt(32.4) }))!;
  assert.equal(a.tone, "goalBeaten");
  assert.equal(a.action, "changeGoal");
  assert.equal(a.suggestedGoalPercent, 32);
  assert.equal(a.title, "You're Beating Your 2026 Savings Goal");
  assert.match(a.body, /saved 32\.4% of your income/);
  assert.match(a.body, /from 25% to 32%/);
});

test("exactly 5 points above counts; under 5 keeps the usual advice", () => {
  assert.equal(
    savingsPlanAdvice(input({ goalPercent: 25, reach: reachAt(30) }))!.tone,
    "goalBeaten",
  );
  const under = savingsPlanAdvice(input({ goalPercent: 25, reach: reachAt(29.9) }))!;
  assert.equal(under.action, "applyPlan");
});

test("the raise never goes past what the year can still reach", () => {
  // Pace is 40%, but overspent months cap the year at 27% — only +2, no raise.
  const a = savingsPlanAdvice(input({ goalPercent: 25, reach: reachAt(40, 27) }));
  assert.notEqual(a?.tone, "goalBeaten");
  const b = savingsPlanAdvice(input({ goalPercent: 25, reach: reachAt(40, 31) }))!;
  assert.equal(b.suggestedGoalPercent, 31);
});

test("a 0% goal still gets the raise when the year is saving", () => {
  const a = savingsPlanAdvice(
    input({
      goalPercent: 0,
      catchUp: plan({ requiredYearSavings: 0, requiredToDate: 0 }),
      reach: reachAt(12),
    }),
  )!;
  assert.equal(a.tone, "goalBeaten");
  assert.equal(a.suggestedGoalPercent, 12);
});

test("no completed months yet → no raise", () => {
  const a = savingsPlanAdvice(input({ goalPercent: 25, reach: reachAt(null) }));
  assert.notEqual(a?.tone, "goalBeaten");
});

test("no income this year → neither goal change fires", () => {
  const empty = plan({ yearIncome: 0, requiredYearSavings: 0, requiredToDate: 0, savedSoFar: 0 });
  assert.equal(savingsPlanAdvice(input({ catchUp: empty, reach: reachAt(null, 0) })), null);
});

test("in January, a month that follows the goal isn't called ahead", () => {
  // Nothing completed yet; investments alone bring the needed rate under 25%.
  const january = plan({
    requiredToDate: 0,
    savedSoFar: 0,
    perMonth: [{ month: "2027-01", suggestedPercent: 20, atCeiling: false }],
  });
  const at = (currentPercent: number) =>
    savingsPlanAdvice(input({ catchUp: january, monthKey: "2027-01", currentPercent }));
  assert.equal(at(25), null);
  assert.equal(at(40)?.tone, "ahead"); // set above the goal: still worth saying
});

test("a goal off the 5% step: on pace stays quiet, short of it asks for the next step", () => {
  const needs = (exactPercent: number) =>
    plan({
      perMonth: ["2026-11", "2026-12"].map((month) => ({
        month,
        suggestedPercent: 35,
        exactPercent,
        atCeiling: false,
      })),
    });
  const at32 = { currentPercent: 32, goalPercent: 32 };
  assert.equal(savingsPlanAdvice(input({ catchUp: needs(32), ...at32 })), null);
  assert.equal(savingsPlanAdvice(input({ catchUp: needs(33), ...at32 }))?.suggestedPercent, 35);
  // This month is set high enough, but December isn't.
  const december = { ...at32, currentPercentFor: () => 10 };
  assert.equal(savingsPlanAdvice(input({ catchUp: needs(32), ...december }))?.suggestedPercent, 35);
});
