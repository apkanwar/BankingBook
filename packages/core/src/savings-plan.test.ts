import { test } from "node:test";
import assert from "node:assert/strict";
import { savingsPlanAdvice, type SavingsPlanAdviceInput } from "./savings-plan";
import type { CatchUpResult } from "./planning";

const fmt = (n: number) => `$${n.toFixed(2)}`;

const plan = (over: Partial<CatchUpResult> = {}): CatchUpResult => ({
  yearIncome: 48000,
  requiredYearSavings: 12000,
  requiredToDate: 9000,
  savedSoFar: 9000,
  unrecoverable: 0,
  perMonth: [
    { month: "2026-11", suggestedPercent: 30, atCeiling: false },
    { month: "2026-12", suggestedPercent: 30, atCeiling: false },
  ],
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
